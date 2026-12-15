/**
 * Kids PD — H, Ness, Tya, Ben and Leo.
 *
 * H, Ness, Tya and Leo stand as their official portraits. Ben has no portrait,
 * so he stays a dressing of the shared `Character` rig: hoodie, shield, and
 * the donut in his hand. `CAST_BUILD` is still the frame width an anchor
 * divides by when it aims a hand.
 */

import { seededPick, seededRange, shade } from '../../shared/materials';
import { Box, Cylinder, Ring, SoftBox, Sphere, type Vec3 } from '../../shared/primitives';
import {
  Character,
  SKELETON,
  type CharacterDetail,
  type CharacterProps,
} from '../../shared/character';
import { CAST_HEIGHT, type CastFigureProps } from './types';
import { PortraitStandee } from './portraitStandee';

type Emission = { emissive: string; emissiveIntensity: number };

function glow(color: string, active: boolean, strength = 1): Emission {
  return { emissive: color, emissiveIntensity: (active ? 1.05 : 0.18) * strength };
}

/**
 * Where an unrigged hand should END UP, in body space.
 *
 * `Character` aims a fixed-pose arm with the sign of both `dx` and `dz`
 * flipped (`aim` in character.tsx), so a target written in front of the
 * figure lands behind it and one out to the side lands across the chest —
 * the museum never noticed because its figures are always rigged. Until the
 * rig is corrected, feed it the target reflected through the shoulder so the
 * hand lands where it is written. Every default hand in this file goes
 * through here; delete the reflection when the rig is fixed.
 */
function reach([x, y, z]: Vec3, side: 1 | -1): Vec3 {
  return [side * 0.266 - x, y, -z];
}

const GOLD = '#d9ad4a';

/* ------------------------------------------------------------------ *
 * The figure
 * ------------------------------------------------------------------ */

type HumanoidProps = Omit<CharacterProps, 'position' | 'rotation' | 'scale'> &
  Pick<CastFigureProps, 'position' | 'rotation' | 'scale'> & {
    id: keyof typeof CAST_HEIGHT;
    /**
     * Frame width, as a fraction of the rig's. A parent scale that is wider
     * than it is tall shears a limb the moment the rig swings it, so this
     * stays within a few percent of 1 — a hint of a build, never the build.
     */
    build?: number;
  };

/**
 * Each detective's frame width, as `Humanoid` applies it on x and z. Exported
 * because an anchor converting a stage point into rig space has to divide by
 * it — `toFigureSpace` in the city's shared.tsx knows the height scale only.
 */
export const CAST_BUILD = {
  'h-detective': 1.05,
  'ness-detective': 0.93,
  'tya-detective': 0.94,
  'ben-detective': 1.12,
  'leo-inventor': 0.96,
} as const;

/** One of ours on the shared rig, standing its canon height at `scale = 1`. */
function Humanoid({
  id,
  build = 1,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  ...figure
}: HumanoidProps) {
  return (
    <group position={position} rotation={rotation} scale={[build, 1, build]}>
      <Character {...figure} scale={(CAST_HEIGHT[id]! / 0.95) * scale} />
    </group>
  );
}

/** Ben's badge is a shield, not a star: a rounded plate over a point. */
function Shield({ position, size, fine }: { position: Vec3; size: number; fine: boolean }) {
  return (
    <group position={position}>
      <SoftBox
        size={[size, size * 0.7, 0.008]}
        radius={size * 0.18}
        position={[0, size * 0.2, 0]}
        color={GOLD}
        finish="brass"
      />
      {fine ? (
        <Cylinder
          position={[0, -size * 0.4, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          radiusTop={size * 0.58}
          height={0.008}
          segments={3}
          color={GOLD}
          finish="brass"
        />
      ) : null}
    </group>
  );
}

/**
 * Hood down at the nape, and the front of a hoodie where asked for it.
 *
 * `front` is the z of the torso's front face — Ben's is deeper than the
 * rig's, and a pocket set to the rig's depth would vanish into his belly.
 */
function Hoodie({
  color,
  fine,
  front = 0.074,
  pocket = false,
  strings = false,
}: {
  color: string;
  fine: boolean;
  front?: number;
  pocket?: boolean;
  strings?: boolean;
}) {
  return (
    <>
      <Sphere
        position={[0, SKELETON.neck - 0.03, -0.085]}
        radius={0.085}
        scale={[1.3, 0.55, 0.7]}
        segments={12}
        color={shade(color, -0.08)}
        finish="fabric"
      />
      {pocket ? (
        // A flat panel on a belly: the sphere falls away 4 cm between the
        // pocket's centre and its bottom corners, so the panel is cut that deep
        // and stands only a few millimetres proud where the belly is fullest.
        <SoftBox
          size={[0.13, 0.055, 0.04]}
          radius={0.008}
          position={[0, SKELETON.waist + 0.01, front - 0.014]}
          color={shade(color, -0.06)}
          finish="fabric"
        />
      ) : null}
      {fine && strings
        ? ([-1, 1] as const).map((side) => (
            <Cylinder
              key={side}
              position={[side * 0.028, SKELETON.chest + 0.04, front + 0.01]}
              radiusTop={0.0035}
              height={0.075}
              segments={6}
              color="#f1ece2"
              finish="fabric"
            />
          ))
        : null}
    </>
  );
}

const SPRINKLES = [0, 1, 2, 3, 4, 5].map((index) => ({
  angle: seededRange('ben-donut', index, 0, Math.PI * 2),
  spin: seededRange('ben-donut', index + 10, 0, Math.PI),
  color: seededPick('ben-donut', index + 20, ['#fff4a3', '#8fd3ff', '#b6f2a0', '#fffdf6']),
}));

/**
 * The donut, held up in the fingers with the frosted face outward.
 *
 * The frosting is a second torus a hair fatter than the dough and pushed
 * forward, so it shows as a glaze on the front and a rim at the sides, and
 * never as a second ring from behind. It wears the locus accent — in the
 * diner that accent IS frosting pink.
 */
function Donut({
  color,
  active,
  detail,
}: {
  color: string;
  active: boolean;
  detail: CharacterDetail;
}) {
  const fine = detail === 'high';
  return (
    <group position={[0, -0.03, 0.05]} rotation={[0.35, 0, 0]}>
      <Ring radius={0.04} tube={0.019} color="#d9a066" finish="fabric" />
      <Ring
        position={[0, 0, 0.007]}
        radius={0.04}
        tube={0.02}
        color={color}
        finish="ceramic"
        {...glow(color, active, 0.7)}
      />
      {fine
        ? SPRINKLES.map((sprinkle, index) => (
            <Box
              key={index}
              size={[0.012, 0.004, 0.004]}
              position={[Math.cos(sprinkle.angle) * 0.04, Math.sin(sprinkle.angle) * 0.04, 0.027]}
              rotation={[0, 0, sprinkle.spin]}
              color={sprinkle.color}
              finish="ceramic"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/** Official portrait. Anchors still pose `rig.root`; the card bobs on its own. */
export function H(props: CastFigureProps) {
  return <PortraitStandee id="h-detective" {...props} />;
}

/** Official portrait. Anchors still pose `rig.root`; the card bobs on its own. */
export function Ness(props: CastFigureProps) {
  return <PortraitStandee id="ness-detective" {...props} />;
}

/** Official portrait. Anchors still pose `rig.root`; the card bobs on its own. */
export function Tya(props: CastFigureProps) {
  return <PortraitStandee id="tya-detective" {...props} />;
}

/** Official portrait. Anchors still pose `rig.root`; the card bobs on its own. */
export function Leo(props: CastFigureProps) {
  return <PortraitStandee id="leo-inventor" {...props} />;
}

/** Big kid: navy hoodie with a shield badge, warm grin, pink frosted donut in one hand; broad frame. */
export function Ben({
  detail,
  color,
  active,
  scale,
  position,
  rotation,
  rig,
  leftHand,
  rightHand,
  mirror,
  leftHold,
  rightHold,
  children,
}: CastFigureProps) {
  const fine = detail === 'high';
  const mx = mirror ? -1 : 1;
  const hoodie = '#1f3466';
  // The hoodie's front face, once the chest and belly below are on: the
  // pocket, the strings, the zip and the badge all sit against this, not the rig.
  const front = 0.12;
  return (
    <Humanoid
      id="ben-detective"
      build={CAST_BUILD['ben-detective']!}
      position={position}
      rotation={rotation}
      scale={scale}
      detail={detail}
      rig={rig}
      mirror={mirror}
      skin="#d9a06e"
      coat={hoodie}
      trousers="#16171a"
      shoes="#151517"
      hair="#3a2415"
      eye="#2a1e1a"
      stance="wide"
      tailored={false}
      leftHand={leftHand ?? reach([-0.22, 0.3, 0.07], -1)}
      rightHand={rightHand ?? reach([0.2, 0.46, 0.17], 1)}
      leftHold={leftHold}
      rightHold={
        rightHold === undefined ? (
          <Donut color={color} active={active} detail={detail} />
        ) : (
          rightHold
        )
      }
    >
      {/* The big-kid middle: a fuller chest and a belly, both hoodie. */}
      <SoftBox
        size={[0.27, 0.17, 0.2]}
        radius={0.06}
        position={[0, SKELETON.chest + 0.015, 0.02]}
        color={hoodie}
        finish="fabric"
      />
      <Sphere
        position={[0, SKELETON.waist + 0.02, 0.02]}
        radius={0.13}
        scale={[1, 0.7, 0.77]}
        segments={14}
        color={hoodie}
        finish="fabric"
      />
      <Hoodie color={hoodie} fine={fine} front={front} pocket strings />
      {fine ? (
        <Box
          size={[0.008, 0.15, 0.006]}
          position={[0, SKELETON.chest + 0.015, front + 0.002]}
          color="#b7b3a8"
          finish="iron"
        />
      ) : null}
      <Shield
        position={[mx * 0.064, SKELETON.chest + 0.045, front + 0.006]}
        size={0.03}
        fine={fine}
      />
      {fine ? (
        <>
          {/* The grin: wider than the rig's mouth, corners turned up, cheeks pushed out by it. */}
          <SoftBox
            size={[0.066, 0.014, 0.014]}
            radius={0.005}
            position={[0, SKELETON.head - 0.058, 0.094]}
            color="#5a2a2a"
            finish="ceramic"
          />
          {([-1, 1] as const).map((side) => (
            <Sphere
              key={side}
              position={[side * 0.036, SKELETON.head - 0.052, 0.09]}
              radius={0.007}
              segments={8}
              color="#5a2a2a"
              finish="ceramic"
            />
          ))}
          {([-1, 1] as const).map((side) => (
            <Sphere
              key={side}
              position={[side * 0.074, SKELETON.head - 0.025, 0.076]}
              radius={0.02}
              scale={[1, 0.8, 0.5]}
              segments={8}
              color="#e3a983"
              finish="ceramic"
            />
          ))}
        </>
      ) : null}
      {children}
    </Humanoid>
  );
}
