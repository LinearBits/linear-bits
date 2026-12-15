/**
 * Bedroom kit.
 *
 * A frame-and-panel bed with turned posts, a mattress with a piped side seam,
 * a duvet whose top edge is turned back to show its lining, and plump piped
 * pillows; nightstands with proud drawers and brass knobs wherever the doorways
 * leave room (a brass reading lamp over the headboard when they don't); a chest
 * of drawers with graduated fronts standing proud of the carcass; a panelled
 * wardrobe with real stiles and rails; a cheval mirror, a bedside rug and a
 * pair of slippers.
 *
 * Furniture is allocated to free wall runs and claims the corners it reaches,
 * so two pieces never end up in the same corner of the room.
 *
 * The wall the doorway is in gets what a bedroom hangs there and nothing else
 * will fit: a shallow cupboard screwed to the plaster with an open shelf under
 * it — chamberstick, tumbler, a towel over the front edge — and the nightgown
 * on a single peg the other side of the door.
 */

import { PALETTE, seededRange, seededUnit, shade } from '../materials';
import { Box, Cylinder, Rug, SoftBox, Sphere, type Vec3 } from '../primitives';
import type { RoomDetail, RoomKitModule, RoomKitProps, RoomSurfaces } from '../types';
import { overhead, runAllocator } from '../floorPlan';
import { wallDistance, endCorner, wallFrame, wallHalf, wallRuns, type Run } from '../wallPlan';

const BED_TIMBER = PALETTE.walnut;

/** Half-width of the square kept clear in the middle of the room for the plinth. */
const ANCHOR_HALF = 0.92;

/**
 * How far a corner piece reaches back along the NEXT wall, measured from where
 * that wall's runs stop rather than from the corner itself — `wallHalf` already
 * sits 0.14 inside the corner, and counting the return from the plaster would
 * charge that margin twice. The wardrobe is the worst of them: 0.56 deep
 * standing 0.34 off its own wall, so 0.62 from the plaster and 0.48 past the
 * end of the runs, plus a knuckle's clearance to hang something beside it.
 */
const CORNER_RETURN = 0.52;

/** Distance from the room centre to the finished face of a wall. */

/** Square tapered leg — a four-sided cylinder, so the taper is real. */
function TaperedLeg({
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
function Knob({ position, radius = 0.026 }: { position: Vec3; radius?: number }) {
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
function Bed({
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
function Nightstand({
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
function ReadingLamp({ position, cast }: { position: Vec3; cast: boolean }) {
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

/** Panelled wardrobe: plinth, carcass, stepped cornice and frame-and-panel doors. */
function Wardrobe({
  width,
  seed,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const depth = 0.56;
  const doors = width > 0.82 ? 2 : 1;
  const doorWidth = (width - 0.05) / doors;
  const face = depth / 2 + 0.017;

  return (
    <group>
      <Box
        size={[width + 0.04, 0.11, depth + 0.04]}
        position={[0, 0.055, 0]}
        color={shade(BED_TIMBER, -0.24)}
        finish="timber"
      />
      <Box
        size={[width + 0.055, 0.028, depth + 0.055]}
        position={[0, 0.124, 0]}
        color={shade(BED_TIMBER, -0.08)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[width, 1.68, depth]}
        position={[0, 0.97, 0]}
        color={shade(BED_TIMBER, -0.08)}
        finish="timber"
      />
      <Box
        size={[width + 0.04, 0.035, depth + 0.04]}
        position={[0, 1.828, 0]}
        color={shade(BED_TIMBER, 0.2)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[width + 0.075, 0.09, depth + 0.075]}
        position={[0, 1.89, 0]}
        color={shade(BED_TIMBER, 0.1)}
        finish="polishedTimber"
      />
      <Box
        size={[width + 0.095, 0.026, depth + 0.095]}
        position={[0, 1.948, 0]}
        color={shade(BED_TIMBER, 0.22)}
        finish="polishedTimber"
        castShadow={false}
      />

      {Array.from({ length: doors }, (_, index) => {
        const x = -width / 2 + 0.025 + doorWidth * (index + 0.5);
        const inner = doorWidth - 0.196;
        const handleX =
          doors === 2
            ? index === 0
              ? doorWidth / 2 - 0.06
              : -doorWidth / 2 + 0.06
            : -doorWidth / 2 + 0.06;
        return (
          <group key={index} position={[x, 0, face]}>
            <Box
              size={[doorWidth - 0.018, 1.66, 0.03]}
              position={[0, 0.97, 0]}
              color={shade(BED_TIMBER, -0.14)}
              finish="timber"
            />
            {[-1, 1].map((sx) => (
              <Box
                key={`stile-${sx}`}
                size={[0.088, 1.66, 0.02]}
                position={[sx * (doorWidth / 2 - 0.053), 0.97, 0.024]}
                color={shade(BED_TIMBER, 0.06)}
                finish="polishedTimber"
                castShadow={false}
              />
            ))}
            {[
              { y: 0.2, height: 0.12 },
              { y: 1.0, height: 0.12 },
              { y: 1.74, height: 0.12 },
            ].map((rail) => (
              <Box
                key={rail.y}
                size={[inner, rail.height, 0.02]}
                position={[0, rail.y, 0.024]}
                color={shade(BED_TIMBER, 0.06)}
                finish="polishedTimber"
                castShadow={false}
              />
            ))}
            {detail === 'high' ? (
              <>
                <Box
                  size={[inner - 0.06, 0.6, 0.014]}
                  position={[0, 0.6, 0.019]}
                  color={shade(BED_TIMBER, 0.16)}
                  finish="polishedTimber"
                  castShadow={false}
                />
                <Box
                  size={[inner - 0.06, 0.54, 0.014]}
                  position={[0, 1.37, 0.019]}
                  color={shade(BED_TIMBER, 0.16)}
                  finish="polishedTimber"
                  castShadow={false}
                />
              </>
            ) : null}
            <Box
              size={[0.028, 0.11, 0.012]}
              position={[handleX, 1.0, 0.036]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Sphere
              position={[handleX, 1.03, 0.056]}
              radius={0.021}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            {immersive ? (
              <Box
                size={[0.016, 0.03, 0.008]}
                position={[handleX, 0.95, 0.038]}
                color={PALETTE.ebony}
                finish="brass"
                castShadow={false}
              />
            ) : null}
          </group>
        );
      })}
      {detail === 'high' ? (
        <SoftBox
          size={[0.26, 0.13, 0.2]}
          radius={0.024}
          smoothness={2}
          position={[seededRange(seed, 3, -width * 0.24, width * 0.24), 2.026, 0]}
          rotation={[0, seededRange(seed, 5, -0.3, 0.3), 0]}
          color={PALETTE.leather}
          finish="fabric"
        />
      ) : null}
    </group>
  );
}

/** Chest of drawers: graduated fronts proud of the carcass, on bracket feet. */
function ChestOfDrawers({
  width,
  accent,
  detail,
  immersive,
}: {
  width: number;
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const depth = 0.46;
  const top = 0.885;
  const face = depth / 2 + 0.016;
  const count = detail === 'low' ? 2 : 3;

  const weights = count === 2 ? [0.92, 1.08] : [0.86, 1.0, 1.14];
  const totalWeight = weights.reduce((sum, value) => sum + value, 0);
  const usable = 0.7 - 0.018 * (count + 1);
  let cursor = 0.85;
  const drawers = weights.map((weight) => {
    const height = (usable * weight) / totalWeight;
    const y = cursor - 0.018 - height / 2;
    cursor -= 0.018 + height;
    return { y, height };
  });

  return (
    <group>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <group key={`foot-${sx}-${sz}`}>
            <Box
              size={[0.1, 0.15, 0.1]}
              position={[sx * (width / 2 - 0.055), 0.075, sz * (depth / 2 - 0.055)]}
              color={shade(BED_TIMBER, -0.24)}
              finish="timber"
            />
            {detail === 'high' ? (
              <Box
                size={[0.09, 0.07, 0.03]}
                position={[sx * (width / 2 - 0.11), 0.115, sz * (depth / 2 - 0.02)]}
                rotation={[0, 0, sx * 0.4]}
                color={shade(BED_TIMBER, -0.3)}
                finish="timber"
                castShadow={false}
              />
            ) : null}
          </group>
        )),
      )}
      <Box
        size={[width, 0.7, depth]}
        position={[0, 0.5, 0]}
        color={shade(BED_TIMBER, -0.06)}
        finish="timber"
      />
      <SoftBox
        size={[width + 0.05, 0.035, depth + 0.05]}
        radius={0.01}
        smoothness={2}
        position={[0, 0.8675, 0]}
        color={shade(BED_TIMBER, 0.16)}
        finish="polishedTimber"
      />
      <Box
        size={[width + 0.055, 0.016, depth + 0.055]}
        position={[0, 0.842, 0]}
        color={shade(BED_TIMBER, 0.04)}
        finish="polishedTimber"
        castShadow={false}
      />

      {drawers.map((drawer) => (
        <group key={drawer.y}>
          <SoftBox
            size={[width - 0.03, drawer.height, 0.032]}
            radius={0.008}
            smoothness={2}
            position={[0, drawer.y, face]}
            color={shade(BED_TIMBER, 0.1)}
            finish="polishedTimber"
          />
          {[-1, 1].map((sx) => (
            <Knob key={sx} position={[sx * width * 0.24, drawer.y, face + 0.016]} />
          ))}
          {immersive ? (
            <Box
              size={[0.018, 0.032, 0.008]}
              position={[0, drawer.y, face + 0.02]}
              color={PALETTE.ebony}
              finish="brass"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}

      {detail === 'high' ? (
        <group position={[width * 0.24, top, 0]}>
          <Cylinder
            position={[0, 0.09, 0]}
            radiusTop={0.08}
            radiusBottom={0.055}
            height={0.18}
            segments={14}
            color={PALETTE.trim}
            finish="ceramic"
          />
          <Cylinder
            position={[0, 0.192, 0]}
            radiusTop={0.055}
            radiusBottom={0.062}
            height={0.028}
            segments={12}
            color={PALETTE.trim}
            finish="ceramic"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.145, 0]}
            radiusTop={0.083}
            radiusBottom={0.08}
            height={0.03}
            segments={14}
            color={accent}
            finish="ceramic"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.008, 0]}
            radiusTop={0.06}
            radiusBottom={0.058}
            height={0.016}
            segments={14}
            color={shade(PALETTE.trim, -0.14)}
            finish="ceramic"
            castShadow={false}
          />
          <Box
            size={[0.2, 0.028, 0.15]}
            position={[-width * 0.44, 0.014, 0]}
            rotation={[0, 0.2, 0]}
            color={PALETTE.leather}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}

/** Cheval dressing mirror on a tilting stand. */
function ChevalMirror({ detail }: { detail: RoomDetail }) {
  return (
    <group>
      {[-1, 1].map((sx) => (
        <group key={`foot-${sx}`} position={[sx * 0.28, 0, 0]}>
          <SoftBox
            size={[0.09, 0.055, 0.36]}
            radius={0.018}
            smoothness={2}
            position={[0, 0.03, 0.03]}
            color={shade(BED_TIMBER, -0.14)}
            finish="timber"
          />
          {detail === 'high'
            ? [-1, 1].map((sz) => (
                <Cylinder
                  key={sz}
                  position={[0, 0.008, 0.03 + sz * 0.13]}
                  radiusTop={0.022}
                  height={0.016}
                  segments={8}
                  color={shade(BED_TIMBER, -0.3)}
                  finish="timber"
                  castShadow={false}
                />
              ))
            : null}
        </group>
      ))}
      {[-1, 1].map((sx) => (
        <group key={`post-${sx}`} position={[sx * 0.28, 0, 0]}>
          <Cylinder
            position={[0, 0.76, 0]}
            rotation={[0, Math.PI / 4, 0]}
            radiusTop={0.032}
            radiusBottom={0.042}
            height={1.4}
            segments={4}
            color={BED_TIMBER}
            finish="polishedTimber"
          />
          <Sphere
            position={[0, 1.49, 0]}
            radius={0.036}
            segments={8}
            scale={[1, 1.15, 1]}
            color={shade(BED_TIMBER, 0.1)}
            finish="polishedTimber"
            castShadow={false}
          />
        </group>
      ))}
      <Box
        size={[0.5, 0.045, 0.045]}
        position={[0, 0.26, 0]}
        color={shade(BED_TIMBER, -0.04)}
        finish="polishedTimber"
        castShadow={false}
      />
      <group position={[0, 0.9, 0.05]} rotation={[-0.16, 0, 0]}>
        <SoftBox
          size={[0.54, 1.06, 0.05]}
          radius={0.014}
          smoothness={2}
          color={shade(BED_TIMBER, 0.08)}
          finish="polishedTimber"
        />
        <Box
          size={[0.47, 0.99, 0.02]}
          position={[0, 0, 0.026]}
          color={shade(BED_TIMBER, 0.2)}
          finish="polishedTimber"
          castShadow={false}
        />
        <Box
          size={[0.43, 0.95, 0.02]}
          position={[0, 0, 0.036]}
          color={shade(PALETTE.glassCool, 0.14)}
          roughness={0.05}
          metalness={0.72}
          castShadow={false}
        />
        {detail === 'high' ? (
          <Box
            size={[0.38, 0.28, 0.008]}
            position={[0, 0.24, 0.048]}
            color={shade(PALETTE.plaster, 0.05)}
            finish="glass"
            opacity={0.32}
            depthWrite={false}
            castShadow={false}
          />
        ) : null}
      </group>
      {[-1, 1].map((sx) => (
        <group key={`knob-${sx}`} position={[sx * 0.28, 0.9, 0.05]}>
          <Cylinder
            rotation={[0, 0, Math.PI / 2]}
            radiusTop={0.02}
            radiusBottom={0.026}
            height={0.03}
            segments={8}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Sphere
            position={[sx * 0.026, 0, 0]}
            radius={0.028}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        </group>
      ))}
    </group>
  );
}

/**
 * Low bedroom chair: tapered legs, a sprung seat cushion with a piped edge, a
 * buttoned back between two upright stiles, roll arms, and a throw folded over
 * one of them.
 *
 * It goes on the length of bed wall left over once the bed is pushed clear of
 * the anchor square — floor the old 3.2 m bay simply did not have.
 */
function BedroomChair({
  accent,
  seed,
  detail,
}: {
  accent: string;
  seed: string;
  detail: RoomDetail;
}) {
  const width = 0.6;
  const depth = 0.58;
  const seatY = 0.4;
  const cloth = shade(PALETTE.wool, 0.06);

  return (
    <group>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <TaperedLeg
            key={`leg-${sx}-${sz}`}
            position={[sx * (width / 2 - 0.06), 0.11, sz * (depth / 2 - 0.07)]}
            height={0.22}
            top={0.032}
            bottom={0.02}
            color={shade(BED_TIMBER, -0.14)}
          />
        )),
      )}
      {/* Frame rail the upholstery sits on, so the legs meet something. */}
      <Box
        size={[width - 0.04, 0.07, depth - 0.08]}
        position={[0, 0.255, 0]}
        color={shade(BED_TIMBER, -0.06)}
        finish="timber"
      />
      <SoftBox
        size={[width, 0.14, depth - 0.04]}
        radius={0.03}
        smoothness={2}
        position={[0, seatY - 0.035, 0]}
        color={cloth}
        finish="fabric"
      />
      <SoftBox
        size={[width - 0.09, 0.09, depth - 0.15]}
        radius={0.036}
        smoothness={2}
        position={[0, seatY + 0.05, 0.02]}
        color={shade(cloth, 0.08)}
        finish="fabric"
      />
      {detail === 'high' ? (
        <SoftBox
          size={[width - 0.086, 0.022, depth - 0.146]}
          radius={0.01}
          smoothness={2}
          position={[0, seatY + 0.05, 0.02]}
          color={shade(cloth, -0.2)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}

      {/* Back: two stiles and a buttoned panel raked between them. */}
      {[-1, 1].map((sx) => (
        <Box
          key={`stile-${sx}`}
          size={[0.055, 0.62, 0.06]}
          position={[sx * (width / 2 - 0.03), 0.63, -depth / 2 + 0.05]}
          rotation={[-0.08, 0, 0]}
          color={BED_TIMBER}
          finish="polishedTimber"
        />
      ))}
      <Box
        size={[width - 0.02, 0.06, 0.07]}
        position={[0, 0.94, -depth / 2 + 0.028]}
        color={shade(BED_TIMBER, 0.12)}
        finish="polishedTimber"
      />
      <SoftBox
        size={[width - 0.11, 0.5, 0.09]}
        radius={0.032}
        smoothness={2}
        position={[0, 0.68, -depth / 2 + 0.075]}
        rotation={[-0.09, 0, 0]}
        color={shade(cloth, 0.03)}
        finish="fabric"
      />
      {detail === 'high'
        ? [-0.13, 0.13].map((x) => (
            <Sphere
              key={`button-${x}`}
              position={[x, 0.7, -depth / 2 + 0.126]}
              radius={0.016}
              segments={8}
              color={shade(cloth, -0.26)}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}

      {/* Roll arms, each carried on the seat rail rather than floating. */}
      {[-1, 1].map((sx) => (
        <group key={`arm-${sx}`}>
          <Cylinder
            position={[sx * (width / 2 - 0.03), 0.61, 0.02]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.048}
            height={depth - 0.16}
            segments={9}
            color={shade(cloth, -0.05)}
            finish="fabric"
          />
          <Box
            size={[0.06, 0.19, depth - 0.18]}
            position={[sx * (width / 2 - 0.03), 0.5, 0.02]}
            color={shade(cloth, -0.1)}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ))}

      {/* Throw folded over the near arm — the cue that a chair is in use. */}
      <group
        position={[-(width / 2 - 0.03), 0.62, 0.06]}
        rotation={[0, 0, seededRange(seed, 3, -0.05, 0.05)]}
      >
        <SoftBox
          size={[0.14, 0.05, 0.36]}
          radius={0.02}
          smoothness={2}
          color={shade(accent, 0.12)}
          finish="fabric"
        />
        <Box
          size={[0.05, 0.3, 0.34]}
          position={[-0.05, -0.17, 0.01]}
          rotation={[0, 0, 0.12]}
          color={shade(accent, 0.02)}
          finish="fabric"
          castShadow={false}
        />
        {detail === 'high' ? (
          <Box
            size={[0.055, 0.04, 0.35]}
            position={[-0.068, -0.31, 0.012]}
            color={shade(accent, -0.18)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
      </group>
    </group>
  );
}

/** A slipper: sole, vamp arch and the dark opening between them. */
function Slipper({ position, rotationY }: { position: Vec3; rotationY: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <SoftBox
        size={[0.105, 0.028, 0.26]}
        radius={0.012}
        smoothness={2}
        position={[0, 0.014, 0]}
        color={shade(PALETTE.leather, -0.16)}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[0.105, 0.06, 0.12]}
        radius={0.028}
        smoothness={3}
        position={[0, 0.048, -0.068]}
        color={shade(PALETTE.leather, 0.1)}
        finish="fabric"
      />
      <Box
        size={[0.075, 0.02, 0.055]}
        position={[0, 0.04, 0.028]}
        color={shade(PALETTE.leather, -0.36)}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[0.1, 0.05, 0.03]}
        radius={0.014}
        smoothness={2}
        position={[0, 0.038, 0.116]}
        color={shade(PALETTE.leather, 0.02)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/**
 * Hanging cupboard with an open shelf under it.
 *
 * A bedroom with no plumbing in it keeps its small business by the door: the
 * chamberstick you carry up, a tumbler of water, a towel. The door is stiles,
 * rails and a raised field like the wardrobe's, because the same hand made
 * both; the carcass is shallow so nobody walking that wall catches a shoulder
 * on it, and the shelf is carried on two struts rather than glued to plaster.
 *
 * Origin sits on the wall face at the underside of the carcass. The cornice
 * finishes 0.05 above `height`, which is what the caller hangs it by.
 */
function HangingCupboard({
  width,
  height,
  accent,
  seed,
  detail,
  immersive,
}: {
  width: number;
  height: number;
  accent: string;
  seed: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const depth = 0.21;
  const doorWidth = width - 0.03;
  const inner = doorWidth - 0.16;
  const doorFace = depth + 0.028;
  const shelfY = -0.17;
  const shelfDepth = depth * 0.72;
  // Which way the door swings changes with the room, so two bedrooms under one
  // roof do not read as the same cupboard bought twice.
  const hinge = seededUnit(seed, 2) > 0.5 ? 1 : -1;
  // Burnt down by however many nights the room has been slept in.
  const candle = seededRange(seed, 6, 0.05, 0.115);

  return (
    <group>
      <Box
        size={[width, height, depth]}
        position={[0, height / 2, depth / 2]}
        color={shade(BED_TIMBER, -0.08)}
        finish="timber"
      />
      <Box
        size={[width + 0.07, 0.05, depth + 0.045]}
        position={[0, height + 0.025, (depth + 0.045) / 2]}
        color={shade(BED_TIMBER, 0.1)}
        finish="polishedTimber"
      />
      <Box
        size={[doorWidth, height - 0.04, 0.028]}
        position={[0, height / 2, depth + 0.014]}
        color={shade(BED_TIMBER, -0.14)}
        finish="timber"
      />

      {detail === 'high' ? (
        <>
          <Box
            size={[width + 0.03, 0.018, depth + 0.022]}
            position={[0, height - 0.008, (depth + 0.022) / 2]}
            color={shade(BED_TIMBER, 0.22)}
            finish="polishedTimber"
            castShadow={false}
          />
          {[-1, 1].map((sx) => (
            <Box
              key={`stile-${sx}`}
              size={[0.058, height - 0.04, 0.016]}
              position={[sx * (doorWidth / 2 - 0.033), height / 2, doorFace + 0.008]}
              color={shade(BED_TIMBER, 0.06)}
              finish="polishedTimber"
              castShadow={false}
            />
          ))}
          {[0.075, height - 0.075].map((y) => (
            <Box
              key={y}
              size={[inner, 0.055, 0.016]}
              position={[0, y, doorFace + 0.008]}
              color={shade(BED_TIMBER, 0.06)}
              finish="polishedTimber"
              castShadow={false}
            />
          ))}
          <Box
            size={[inner - 0.03, height - 0.21, 0.012]}
            position={[0, height / 2, doorFace + 0.002]}
            color={shade(BED_TIMBER, 0.16)}
            finish="polishedTimber"
            castShadow={false}
          />
        </>
      ) : null}

      <Knob
        position={[-hinge * (doorWidth / 2 - 0.033), height * 0.46, doorFace + 0.016]}
        radius={0.019}
      />
      {immersive ? (
        <Box
          size={[0.014, 0.026, 0.008]}
          position={[-hinge * (doorWidth / 2 - 0.033), height * 0.46 - 0.062, doorFace + 0.012]}
          color={PALETTE.ebony}
          finish="brass"
          castShadow={false}
        />
      ) : null}

      <Box
        size={[width + 0.06, 0.026, shelfDepth]}
        position={[0, shelfY, shelfDepth / 2]}
        color={shade(BED_TIMBER, 0.06)}
        finish="polishedTimber"
      />
      {detail === 'high'
        ? [-1, 1].map((sx) => (
            <Box
              key={`strut-${sx}`}
              size={[0.02, 0.14, 0.026]}
              position={[sx * (width / 2 - 0.015), shelfY - 0.058, shelfDepth * 0.36]}
              rotation={[0.66, 0, 0]}
              color={shade(BED_TIMBER, -0.16)}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}

      {/* Chamberstick: the pan you carry it by, the socket, and the stub. */}
      <group position={[-width * 0.27, shelfY + 0.013, shelfDepth * 0.52]}>
        <Cylinder
          position={[0, 0.007, 0]}
          radiusTop={0.05}
          radiusBottom={0.056}
          height={0.014}
          segments={12}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
        {detail === 'high' ? (
          <Cylinder
            position={[0, 0.027, 0]}
            radiusTop={0.017}
            radiusBottom={0.023}
            height={0.026}
            segments={10}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
        ) : null}
        <Cylinder
          position={[0, 0.04 + candle / 2, 0]}
          radiusTop={0.011}
          radiusBottom={0.013}
          height={candle}
          segments={8}
          color={shade(PALETTE.linen, 0.04)}
          finish="ceramic"
          castShadow={false}
        />
        {immersive ? (
          <Cylinder
            rotation={[0, 0, Math.PI / 2]}
            position={[0.062, 0.012, 0]}
            radiusTop={0.007}
            height={0.036}
            segments={6}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        ) : null}
      </group>

      {immersive ? (
        <Cylinder
          position={[-width * 0.06, shelfY + 0.055, shelfDepth * 0.44]}
          radiusTop={0.031}
          radiusBottom={0.026}
          height={0.084}
          segments={12}
          color={PALETTE.glassCool}
          finish="glass"
          opacity={0.42}
          depthWrite={false}
          castShadow={false}
        />
      ) : null}

      {/* Towel thrown over the front edge of the shelf, not folded onto it. */}
      {detail === 'high' ? (
        <group
          position={[width * 0.29, shelfY, shelfDepth]}
          rotation={[0, 0, seededRange(seed, 11, -0.06, 0.06)]}
        >
          <SoftBox
            size={[0.19, 0.05, 0.058]}
            radius={0.022}
            smoothness={2}
            position={[0, 0.005, -0.012]}
            color={shade(accent, 0.24)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.175, 0.2, 0.022]}
            position={[0.004, -0.118, 0.007]}
            color={shade(accent, 0.16)}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}

/**
 * The nightgown, left on the peg by the door.
 *
 * One turned peg and not a rail of them: the hall has the rail, a bedroom hangs
 * a single thing beside the door and that is what it hangs. The gown falls in
 * two planes — the body off the peg, a sleeve swung forward of it — because
 * nothing worn ever hangs flat again.
 *
 * Origin is the peg's fixing, on the wall face.
 */
function NightgownPeg({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const linen = shade(PALETTE.linen, 0.02);

  return (
    <group>
      <Cylinder
        position={[0, 0, 0.05]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.015}
        radiusBottom={0.027}
        height={0.1}
        segments={8}
        color={shade(BED_TIMBER, 0.04)}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <Sphere
          position={[0, 0, 0.105]}
          radius={0.021}
          segments={8}
          color={shade(BED_TIMBER, 0.12)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}
      <group position={[0, 0, 0.062]} rotation={[0, 0, seededRange(seed, 4, -0.07, 0.07)]}>
        <SoftBox
          size={[0.28, 0.58, 0.075]}
          radius={0.036}
          smoothness={2}
          position={[0, -0.31, 0]}
          color={linen}
          finish="fabric"
        />
        {detail === 'high' ? (
          <>
            <SoftBox
              size={[0.22, 0.13, 0.07]}
              radius={0.032}
              smoothness={2}
              position={[0, -0.055, 0.004]}
              color={shade(linen, 0.06)}
              finish="fabric"
              castShadow={false}
            />
            <Box
              size={[0.075, 0.29, 0.05]}
              position={[-0.115, -0.435, 0.026]}
              rotation={[0, 0, 0.14]}
              color={shade(linen, -0.08)}
              finish="fabric"
              castShadow={false}
            />
          </>
        ) : null}
        {immersive ? (
          <Box
            size={[0.13, 0.035, 0.062]}
            position={[0, -0.022, 0.012]}
            color={shade(linen, -0.16)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
      </group>
    </group>
  );
}

/**
 * The bedroom's ceiling light: a pleated cloth shade on a plain cord.
 *
 * The sleeping room was the lightest-furnished kit in the house — 172 meshes,
 * only 16 of them above 1.7 m — and the whole volume over the joinery was
 * empty. A shade is the cheapest thing that fills it honestly: it is what hangs
 * in a bedroom, it costs eight meshes, and it reads from the doorway, which is
 * where a learner meets the room.
 *
 * Cloth rather than glass, so it stays quiet against the bed hangings, and the
 * warm rim under it is emissive only. See `KitLight`.
 */
function CeilingShade({
  mount,
  detail,
}: {
  mount: { ceiling: number; drop: number; y: number };
  detail: RoomDetail;
}) {
  const head = mount.y;
  const cloth = shade(PALETTE.linen, 0.06);
  return (
    <group>
      <Cylinder
        position={[0, mount.ceiling - 0.014, 0]}
        radiusTop={0.056}
        radiusBottom={0.046}
        height={0.028}
        segments={10}
        color={PALETTE.trim}
        finish="paintedTrim"
        castShadow={false}
      />
      <Cylinder
        position={[0, head + mount.drop / 2, 0]}
        radiusTop={0.006}
        height={mount.drop}
        segments={6}
        color={shade(PALETTE.linen, -0.28)}
        finish="fabric"
        castShadow={false}
      />
      <Cylinder
        position={[0, head - 0.09, 0]}
        radiusTop={0.086}
        radiusBottom={0.166}
        height={0.19}
        segments={14}
        color={cloth}
        finish="fabric"
      />
      {/* A band top and bottom: the two hoops a fabric shade is built on, and
          the only parts of it that catch a highlight. */}
      <Cylinder
        position={[0, head - 0.004, 0]}
        radiusTop={0.088}
        height={0.012}
        segments={14}
        color={shade(cloth, -0.16)}
        finish="fabric"
        castShadow={false}
      />
      <Cylinder
        position={[0, head - 0.19, 0]}
        radiusTop={0.168}
        height={0.014}
        segments={14}
        color={shade(cloth, -0.16)}
        finish="fabric"
        castShadow={false}
      />
      <Cylinder
        position={[0, head - 0.176, 0]}
        radiusTop={0.152}
        height={0.012}
        segments={14}
        color={PALETTE.lampWarm}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={1.5}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Sphere
          position={[0, head - 0.13, 0]}
          radius={0.042}
          segments={10}
          color={PALETTE.lampCore}
          emissive={PALETTE.lampWarm}
          emissiveIntensity={2}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * What ends up on top of a wardrobe.
 *
 * Nobody leaves nearly a metre of clear timber at head height empty, and the
 * census said the room did: 1.96 m of polished cornice with nothing on it, in
 * the one part of the volume the kit had no other content for. Hat boxes and a
 * cased blanket are the honest answer — bulky, light, and needed twice a year,
 * which is exactly what goes up there.
 */
function WardrobeTop({ seed, width, detail }: { seed: string; width: number; detail: RoomDetail }) {
  const box = shade(PALETTE.oakPale, 0.16);
  const lid = shade(PALETTE.brick, 0.1);
  return (
    <group>
      <Cylinder
        position={[-width * 0.22, 0.085, 0]}
        radiusTop={0.155}
        radiusBottom={0.165}
        height={0.17}
        segments={14}
        color={box}
        finish="fabric"
      />
      <Cylinder
        position={[-width * 0.22, 0.182, 0]}
        radiusTop={0.164}
        radiusBottom={0.172}
        height={0.04}
        segments={14}
        color={lid}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[-width * 0.22 + 0.03, 0.244, 0.02]}
            radiusTop={0.115}
            radiusBottom={0.122}
            height={0.09}
            segments={12}
            color={shade(box, -0.12)}
            finish="fabric"
            castShadow={false}
          />
          <Cylinder
            position={[-width * 0.22 + 0.03, 0.3, 0.02]}
            radiusTop={0.126}
            height={0.026}
            segments={12}
            color={shade(lid, -0.16)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
      {/* A blanket rolled and strapped, set down at a careless angle — the cue
          that says somebody put it there rather than that it was modelled. */}
      <group position={[width * 0.24, 0.09, 0]} rotation={[0, seededRange(seed, 61, -0.3, 0.3), 0]}>
        <Cylinder
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={0.088}
          height={Math.min(0.54, width * 0.46)}
          segments={12}
          color={shade(PALETTE.wool, 0.12)}
          finish="fabric"
        />
        {detail === 'high' ? (
          <Box
            size={[0.03, 0.185, 0.185]}
            color={shade(PALETTE.leather, -0.12)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
      </group>
    </group>
  );
}

/**
 * The top of the chest, as somebody actually leaves it: a ewer standing in its
 * basin, a folded pile that has slid, and a candlestick pushed to the back.
 */
function ChestTop({
  seed,
  width,
  accent,
  detail,
}: {
  seed: string;
  width: number;
  accent: string;
  detail: RoomDetail;
}) {
  const china = shade(PALETTE.trim, -0.02);
  return (
    <group>
      <Cylinder
        position={[-width * 0.26, 0.03, 0]}
        radiusTop={0.145}
        radiusBottom={0.108}
        height={0.06}
        segments={14}
        color={china}
        finish="ceramic"
      />
      <Cylinder
        position={[-width * 0.26, 0.058, 0]}
        radiusTop={0.128}
        height={0.01}
        segments={14}
        color={shade(accent, 0.22)}
        finish="ceramic"
        castShadow={false}
      />
      <group
        position={[-width * 0.26, 0.06, 0]}
        rotation={[0, seededRange(seed, 71, -0.5, 0.5), 0]}
      >
        <Cylinder
          position={[0, 0.075, 0]}
          radiusTop={0.062}
          radiusBottom={0.082}
          height={0.15}
          segments={12}
          color={china}
          finish="ceramic"
        />
        <Cylinder
          position={[0, 0.162, 0]}
          radiusTop={0.07}
          radiusBottom={0.06}
          height={0.03}
          segments={12}
          color={shade(china, -0.1)}
          finish="ceramic"
          castShadow={false}
        />
        {detail === 'high' ? (
          <Box
            size={[0.024, 0.09, 0.016]}
            position={[0.078, 0.1, 0]}
            rotation={[0, 0, -0.2]}
            color={china}
            finish="ceramic"
            castShadow={false}
          />
        ) : null}
      </group>

      {/* Linen folded and stacked, the top one askew. */}
      <group
        position={[width * 0.2, 0, 0.01]}
        rotation={[0, seededRange(seed, 73, -0.24, 0.24), 0]}
      >
        <SoftBox
          size={[0.28, 0.05, 0.2]}
          radius={0.012}
          position={[0, 0.025, 0]}
          color={shade(PALETTE.linen, 0.06)}
          finish="fabric"
          castShadow={false}
        />
        <SoftBox
          size={[0.26, 0.042, 0.19]}
          radius={0.012}
          position={[seededRange(seed, 75, -0.03, 0.03), 0.07, seededRange(seed, 77, -0.02, 0.02)]}
          rotation={[0, seededRange(seed, 79, -0.3, 0.3), 0]}
          color={shade(PALETTE.linen, -0.06)}
          finish="fabric"
          castShadow={false}
        />
      </group>

      {detail === 'high' ? (
        <group position={[width * 0.38, 0, -0.09]}>
          <Cylinder
            position={[0, 0.008, 0]}
            radiusTop={0.048}
            radiusBottom={0.054}
            height={0.016}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.05, 0]}
            radiusTop={0.012}
            radiusBottom={0.018}
            height={0.07}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.12, 0]}
            radiusTop={0.018}
            radiusBottom={0.02}
            height={0.075}
            segments={8}
            color={shade(PALETTE.linen, 0.04)}
            finish="ceramic"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}

const surfaces: RoomSurfaces = {
  floor: 'carpet',
  wall: PALETTE.plaster,
  wainscot: shade(PALETTE.linen, -0.03),
  ceiling: PALETTE.trim,
  grain: 'z',
};

function Kit({ room, locus, detail, immersive }: RoomKitProps) {
  const seed = room.locusId;
  const accent = locus.color;

  const runs = wallRuns(room, 1.95, 0.66);
  const { take, used } = runAllocator(room, runs);

  const bedRun = take(0.86, 0.7);
  const bedSide = bedRun?.side ?? 'north';
  const bedHalf = wallHalf(room, bedSide);
  // The bed can only be as wide as the wall left over once the anchor square is
  // subtracted from one end of it — 1.32 m was a flat guess that pushed the
  // frame over the plinth in every bay narrower than about 4 m.
  const bedWidth = bedRun
    ? Math.min(1.32, Math.max(0.9, bedRun.length - 0.04), Math.max(0.9, bedHalf - ANCHOR_HALF))
    : 0.94;
  // Real bed length, but never long enough to charge into the opposite wall.
  const bedLength = Math.min(1.96, wallDistance(room, bedSide) * 2 - 0.5);
  const preferred =
    Math.sign(bedRun?.center || 1) *
    Math.max(Math.abs(bedRun?.center ?? 0), ANCHOR_HALF + bedWidth / 2);
  const lateral = bedRun
    ? Math.min(
        Math.max(preferred, bedRun.center - bedRun.length / 2 + bedWidth / 2),
        bedRun.center + bedRun.length / 2 - bedWidth / 2,
      )
    : 0;
  const clampedLateral = Math.min(
    Math.max(lateral, -bedHalf + bedWidth / 2),
    bedHalf - bedWidth / 2,
  );

  const standFits = (offset: number): boolean => {
    if (!bedRun) return false;
    const from = offset - 0.24;
    const to = offset + 0.24;
    return (
      from > bedRun.center - bedRun.length / 2 - 0.02 &&
      to < bedRun.center + bedRun.length / 2 + 0.02
    );
  };
  const leftStand = clampedLateral - bedWidth / 2 - 0.28;
  const rightStand = clampedLateral + bedWidth / 2 + 0.28;
  const stands = [leftStand, rightStand].filter(standFits);

  const wardrobeRun = take(0.72, 0.62);
  const chestRun = take(0.7, 0.55);
  const mirrorRun = take(0.5, 0.34);

  // Nothing above has ever touched the wall the doorway is in. `take` hands out
  // a corner along with every run, so once the bed, wardrobe, chest and cheval
  // hold the four corners it refuses everything afterwards, however much bare
  // plaster is left between them — and that plaster is exactly what the walker
  // turns round into.
  //
  // Hung, the corner is a different question. Only a piece that stands PAST the
  // height the joinery hangs at is in the way: the wardrobe, the cheval, and
  // the headboard post at the bed's corner. The chest tops out at 0.89 and the
  // nightstand lamps just under a metre, so both pass beneath it.
  const tallCorners = new Set<string>();
  const noteTall = (run: Run | undefined, halfLength: number) => {
    if (!run) return;
    const half = wallHalf(room, run.side);
    const reach = Math.min(halfLength, run.length / 2);
    if (run.center - reach < -half + 0.44) tallCorners.add(endCorner(run.side, -1));
    if (run.center + reach > half - 0.44) tallCorners.add(endCorner(run.side, 1));
  };
  noteTall(bedRun, 0.7);
  noteTall(wardrobeRun, 0.62);
  noteTall(mirrorRun, 0.34);

  /**
   * A stretch of bare wall to hang something on, measured from the doorway end.
   *
   * The far side of an opening is the one part of a pierced wall guaranteed to
   * stay clear — nothing may block a door — and it is where a hand puts things
   * anyway. An end that runs into a corner one of the tall pieces holds gets
   * pulled in past its return first; a run bounded at both ends the same way
   * has no near side, so that one centres.
   */
  const hang = (width: number): { run: Run; center: number } | undefined => {
    for (const run of runs) {
      if (used.has(run)) continue;
      const half = wallHalf(room, run.side);
      const low = run.center - run.length / 2;
      const high = run.center + run.length / 2;
      const from = tallCorners.has(endCorner(run.side, -1))
        ? Math.max(low, -half + CORNER_RETURN)
        : low;
      const to = tallCorners.has(endCorner(run.side, 1))
        ? Math.min(high, half - CORNER_RETURN)
        : high;
      if (to - from < width + 0.06) continue;
      used.add(run);
      const lowOpen = low > -half + 0.02;
      const highOpen = high < half - 0.02;
      if (lowOpen === highOpen) return { run, center: (from + to) / 2 };
      return { run, center: lowOpen ? from + width / 2 + 0.05 : to - width / 2 - 0.05 };
    }
    return undefined;
  };

  // Joinery in this house stops under the picture rail, and RoomShell hangs
  // that rail 0.42 below the ceiling — so the cupboard reads its height off the
  // room instead of guessing one, and a lower bay simply hangs it lower.
  const railY = room.size.height - 0.42;
  const cupHeight = 0.5;
  const cupTop = railY - 0.06;
  // Below this the shelf would land in the top of a chest of drawers.
  const cupboard = cupTop - cupHeight > 1.28 ? hang(0.56) : undefined;
  const peg = hang(0.3);
  const pegY = Math.min(1.62, railY - 0.4);

  const bedFrame = bedRun ? wallFrame(room, bedRun.side) : null;
  const rugSide = clampedLateral <= 0 ? 1 : -1;

  // Bedside rug: sized and stood off the wall from the strip between the bed
  // wall and the anchor square, instead of a fixed 0.72 × 1.34 m at 0.95 m —
  // which slid its corner under the plinth as soon as the room grew.
  const bedWallDistance = wallDistance(room, bedSide);
  const rugDepth = Math.min(1.34, Math.max(0.72, bedWallDistance - ANCHOR_HALF - 0.12));
  const rugWidth = Math.min(0.82, Math.max(0.52, Math.abs(clampedLateral) - bedWidth / 2 - 0.08));
  const rugStandoff = 0.08 + rugDepth / 2;

  // The far end of the bed wall, which a 3.7 m bay leaves genuinely empty once
  // the bed is pushed clear of the middle: that is where the chair goes.
  const chairDir: 1 | -1 = clampedLateral > 0 ? -1 : 1;
  const towardChair = (value: number) => chairDir * value;
  // Bounded by the RUN, not just the wall, so the chair can never drift across
  // the doorway that split the run in the first place.
  const chairU = Math.min(
    bedHalf - 0.4,
    bedRun ? towardChair(bedRun.center) + bedRun.length / 2 - 0.34 : 0,
  );
  const occupiedU = Math.max(
    towardChair(clampedLateral) + bedWidth / 2,
    ...stands.map((offset) => towardChair(offset) + 0.24),
  );
  const chairLateral = bedRun && chairU - 0.32 > occupiedU + 0.16 ? towardChair(chairU) : null;
  const chairStandoff = Math.min(0.44, Math.max(0.34, bedWallDistance - ANCHOR_HALF - 0.32));

  /* Hung nearer the ceiling than most fixtures in the house: a bedroom shade is
     wide, and the bed and the wardrobe are both under it. */
  const shadeMount = overhead(room, seed, 81, { standoff: 0.5, headroom: 2.02, maxDrop: 0.42 });
  const wardrobeWidth = wardrobeRun ? Math.min(1.32, wardrobeRun.length - 0.06) : 0;
  const chestWidth = chestRun ? Math.min(1.16, chestRun.length - 0.06) : 0;

  return (
    <group>
      <group position={[shadeMount.x, 0, shadeMount.z]}>
        <CeilingShade mount={shadeMount} detail={detail} />
      </group>

      {bedRun && bedFrame ? (
        <group position={bedFrame.position} rotation={[0, bedFrame.rotationY, 0]}>
          <group position={[clampedLateral, 0, 0.04]}>
            <Bed width={bedWidth} length={bedLength} accent={accent} detail={detail} />
          </group>
          {stands.map((offset, index) => (
            <Nightstand
              key={offset}
              position={[offset, 0, 0.3]}
              rotationY={0}
              cast={immersive && index === 0}
              detail={detail}
              immersive={immersive}
            />
          ))}
          {stands.length === 0 ? (
            <ReadingLamp
              position={[clampedLateral + bedWidth / 2 - 0.12, 1.44, 0.05]}
              cast={immersive}
            />
          ) : null}
          <group
            position={[
              clampedLateral + rugSide * (bedWidth / 2 + rugWidth / 2 + 0.06),
              0.015,
              rugStandoff,
            ]}
          >
            <Rug
              width={rugWidth}
              depth={rugDepth}
              color={shade(accent, -0.18)}
              field={shade(PALETTE.wool, -0.24)}
            />
            {detail === 'high' ? (
              <>
                <Slipper position={[-0.09, 0.03, -rugDepth * 0.26]} rotationY={0.24} />
                <Slipper position={[0.08, 0.03, -rugDepth * 0.22]} rotationY={-0.18} />
              </>
            ) : null}
          </group>
          {chairLateral !== null && detail !== 'low' ? (
            <group
              position={[chairLateral, 0, chairStandoff]}
              rotation={[0, chairDir * -0.42 + seededRange(seed, 15, -0.12, 0.12), 0]}
            >
              <BedroomChair accent={accent} seed={`${seed}-chair`} detail={detail} />
            </group>
          ) : null}
        </group>
      ) : null}

      {wardrobeRun ? (
        <group
          position={wallFrame(room, wardrobeRun.side).position}
          rotation={[0, wallFrame(room, wardrobeRun.side).rotationY, 0]}
        >
          <group position={[wardrobeRun.center, 0, 0.34]}>
            <Wardrobe
              width={wardrobeWidth}
              seed={`${seed}-wardrobe`}
              detail={detail}
              immersive={immersive}
            />
            {/* The cornice top face, 1.961 m up. */}
            <group position={[0, 1.961, 0]}>
              <WardrobeTop seed={`${seed}-top`} width={wardrobeWidth} detail={detail} />
            </group>
          </group>
        </group>
      ) : null}

      {chestRun ? (
        <group
          position={wallFrame(room, chestRun.side).position}
          rotation={[0, wallFrame(room, chestRun.side).rotationY, 0]}
        >
          <group position={[chestRun.center, 0, 0.29]}>
            <ChestOfDrawers
              width={chestWidth}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
            {/* The chest's own top face. */}
            <group position={[0, 0.885, 0]}>
              <ChestTop
                seed={`${seed}-chest-top`}
                width={chestWidth}
                accent={accent}
                detail={detail}
              />
            </group>
          </group>
        </group>
      ) : null}

      {mirrorRun && detail !== 'low' ? (
        <group
          position={wallFrame(room, mirrorRun.side).position}
          rotation={[0, wallFrame(room, mirrorRun.side).rotationY, 0]}
        >
          <group
            position={[mirrorRun.center, 0, 0.32]}
            rotation={[0, seededRange(seed, 9, -0.5, 0.5), 0]}
          >
            <ChevalMirror detail={detail} />
          </group>
        </group>
      ) : null}

      {detail === 'high' && seededUnit(seed, 13) > 0.4 && chestRun ? (
        <group
          position={wallFrame(room, chestRun.side).position}
          rotation={[0, wallFrame(room, chestRun.side).rotationY, 0]}
        >
          <group position={[chestRun.center, 1.72, 0.04]}>
            <SoftBox
              size={[0.46, 0.56, 0.045]}
              radius={0.014}
              smoothness={2}
              color={shade(BED_TIMBER, 0.1)}
              finish="polishedTimber"
            />
            <Box
              size={[0.4, 0.5, 0.016]}
              position={[0, 0, 0.028]}
              color={shade(BED_TIMBER, 0.24)}
              finish="polishedTimber"
              castShadow={false}
            />
            <Box
              size={[0.34, 0.44, 0.014]}
              position={[0, 0, 0.038]}
              color={shade(PALETTE.linen, 0.06)}
              finish="paintedTrim"
              castShadow={false}
            />
            <Box
              size={[0.21, 0.25, 0.01]}
              position={[0, 0.02, 0.047]}
              color={shade(accent, -0.1)}
              finish="fabric"
              castShadow={false}
            />
          </group>
        </group>
      ) : null}

      {cupboard ? (
        <group
          position={wallFrame(room, cupboard.run.side).position}
          rotation={[0, wallFrame(room, cupboard.run.side).rotationY, 0]}
        >
          {/* Screwed to the plaster, so it clears the skirting the standing
              furniture has to hold off for. */}
          <group position={[cupboard.center, cupTop - cupHeight - 0.05, 0.012]}>
            <HangingCupboard
              width={0.56}
              height={cupHeight}
              accent={accent}
              seed={`${seed}-cupboard`}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      ) : null}

      {peg ? (
        <group
          position={wallFrame(room, peg.run.side).position}
          rotation={[0, wallFrame(room, peg.run.side).rotationY, 0]}
        >
          <group position={[peg.center, pegY, 0.012]}>
            <NightgownPeg seed={`${seed}-gown`} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}
    </group>
  );
}

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
