/**
 * Citizens — Professor Quest, Dex Spellman, Link Lincoln, Bruno Uno, Hipster
 * Pete and Dash.
 *
 * Quest, Dex, Link and Bruno stand as their official portraits. Pete and Dash
 * have no portrait, so they stay dressings of the shared `Character` rig.
 * Holds and children still arrive in the rig's 0.95 m body space.
 */

import type { CityCharacterId } from './types';
import { shade } from '../../shared/materials';
import { Box, Cylinder, SoftBox, Sphere, Surface, type Vec3 } from '../../shared/primitives';
import { unitIcosahedron } from '../../shared/primitives';
import {
  Character,
  SKELETON,
  type CharacterDetail,
  type CharacterRig,
} from '../../shared/character';
import { CAST_HEIGHT, type CastFigureProps } from './types';
import { PortraitStandee } from './portraitStandee';

type Emission = { emissive: string; emissiveIntensity: number };

/** A low idle glow so the accent element still reads unselected, full when active. */
function glow(color: string, active: boolean, strength = 1): Emission {
  return { emissive: color, emissiveIntensity: (active ? 1.05 : 0.18) * strength };
}

/** The rig stands 0.95 m at scale 1; the learner must see the canon height. */
function canon(id: CityCharacterId, scale: number): number {
  return (CAST_HEIGHT[id]! / 0.95) * scale;
}

/** Half the distance between the shoulders — `character.tsx` keeps its copy private. */
const SHOULDER_X = 0.133;

/**
 * Where a fixed-pose hand should END UP, in body space.
 *
 * `Character`'s aim swings the arm through the shoulder: a point out to the
 * left and forward puts the hand in to the right and back (measured — aiming
 * the left hand at (0, 0.45, -0.15) lands it at (-0.35, 0.46, 0.13)). So the
 * defaults below are authored as the hand's real position and reflected here.
 * Fix `aim()` in `../character.tsx` and delete this; a caller's own points pass
 * through untouched either way.
 *
 * Keep the intended point BELOW the shoulder (y < 0.545): the aim's pitch and
 * roll both take their sign from the same `-dy`, so the arm's y component is
 * `-cos r · cos p` and can never turn upward — a raised hand comes out down
 * and behind. Raised arms are the rig's job, via `poseCharacter`.
 */
function reach(side: -1 | 1, [x, y, z]: Vec3): Vec3 {
  return [2 * side * SHOULDER_X - x, y, -z];
}

/** A rigged figure hangs its arms for `poseCharacter`; only a fixed one aims them. */
function fixed(
  rig: CharacterRig | undefined,
  given: Vec3 | undefined,
  side: -1 | 1,
  fallback: Vec3,
): Vec3 | undefined {
  return given ?? (rig ? undefined : reach(side, fallback));
}

/**
 * A strap between two points on one face of the body: the box is authored
 * vertical and rolled about z, so its axis is (-sin φ, cos φ) and φ falls out
 * of the run and rise directly.
 */
function Strap({
  from,
  to,
  width,
  depth,
  z,
  color,
}: {
  from: [number, number];
  to: [number, number];
  width: number;
  depth: number;
  z: number;
  color: string;
}) {
  const dx = to[0]! - from[0]!;
  const dy = to[1]! - from[1]!;
  return (
    <Box
      size={[width, Math.hypot(dx, dy), depth]}
      position={[(from[0]! + to[0]!) / 2, (from[1]! + to[1]!) / 2, z]}
      rotation={[0, 0, Math.atan2(-dx, dy)]}
      color={color}
      finish="fabric"
    />
  );
}

/**
 * A backpack hung behind the chest, with straps over the shoulders and down
 * the front. `x` is where the front straps fall — a jacket with lapels needs
 * them wider than a flannel shirt does.
 */
function Backpack({
  size,
  y,
  body,
  trim,
  detail,
  strapX = 0.078,
  bedroll,
}: {
  size: Vec3;
  y: number;
  body: string;
  trim: string;
  detail: CharacterDetail;
  strapX?: number;
  bedroll?: string;
}) {
  const fine = detail === 'high';
  const [width, height, depth] = size;
  // The chest box is 0.148 deep, so its back face is at z -0.074.
  const z = -0.08 - depth / 2;
  return (
    <>
      <SoftBox size={size} radius={0.03} position={[0, y, z]} color={body} finish="fabric" />
      <SoftBox
        size={[width + 0.012, 0.055, depth + 0.012]}
        radius={0.02}
        position={[0, y + height / 2 + 0.008, z]}
        color={shade(body, -0.14)}
        finish="fabric"
      />
      {([-1, 1] as const).map((side) => (
        <Box
          key={side}
          size={[0.034, 0.014, 0.19]}
          position={[side * strapX, SKELETON.shoulder + 0.038, -0.03]}
          color={trim}
          finish="fabric"
        />
      ))}
      {fine ? (
        <>
          {([-1, 1] as const).map((side) => (
            <Box
              key={side}
              size={[0.034, 0.16, 0.014]}
              position={[side * strapX, SKELETON.chest + 0.01, 0.079]}
              color={trim}
              finish="fabric"
            />
          ))}
          {([-1, 1] as const).map((side) => (
            <SoftBox
              key={side}
              size={[0.03, height * 0.5, depth * 0.6]}
              radius={0.012}
              position={[side * (width / 2 + 0.012), y - height * 0.12, z]}
              color={shade(body, 0.1)}
              finish="fabric"
            />
          ))}
          <Box
            size={[0.04, 0.026, 0.012]}
            position={[0, y + height / 2 + 0.008, z + depth / 2 + 0.01]}
            color="#b9922f"
            finish="brass"
          />
          {bedroll ? (
            // Over the pack's rear half: on its centre line the roll's front
            // quadrant sits inside the hair's bun at the nape (z -0.141).
            <Cylinder
              rotation={[0, 0, Math.PI / 2]}
              position={[0, y + height / 2 + 0.08, z - 0.03]}
              radiusTop={0.044}
              radiusBottom={0.044}
              height={width + 0.04}
              segments={12}
              color={bedroll}
              finish="fabric"
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}

/** Official portrait. Anchors still pose `rig.root`; the card bobs on its own. */
export function ProfessorQuest(props: CastFigureProps) {
  return <PortraitStandee id="professor-quest" {...props} />;
}

/** Official portrait. Anchors still pose `rig.root`; the card bobs on its own. */
export function Dex(props: CastFigureProps) {
  return <PortraitStandee id="dex-spellman" {...props} />;
}

/** Official portrait. Anchors still pose `rig.root`; the card bobs on its own. */
export function Link(props: CastFigureProps) {
  return <PortraitStandee id="link-lincoln" {...props} />;
}

/** Official portrait. Anchors still pose `rig.root`; the card bobs on its own. */
export function Bruno(props: CastFigureProps) {
  return <PortraitStandee id="bruno-uno" {...props} />;
}

/* ------------------------------------------------------------------ *
 * Hipster Pete
 * ------------------------------------------------------------------ */

const PETE_FLANNEL = '#a8362f';
const PETE_BEANIE = '#3f6f5f';

export function HipsterPete({
  scale = 1,
  detail,
  color,
  active,
  rig,
  leftHand,
  rightHand,
  leftHold,
  children,
  ...rest
}: CastFigureProps) {
  const fine = detail === 'high';
  return (
    <Character
      {...rest}
      rig={rig}
      detail={detail}
      scale={canon('hipster-pete', scale)}
      skin="#d6a37a"
      coat={PETE_FLANNEL}
      sleeves="#7a2a26"
      trousers="#4a5a4e"
      shoes="#5a4030"
      hair="#8a5a34"
      eye="#5a7a5a"
      tailored={false}
      leftHand={fixed(rig, leftHand, -1, [-0.19, 0.5, 0.2])}
      rightHand={fixed(rig, rightHand, 1, [0.22, 0.31, 0.06])}
      leftHold={
        leftHold !== undefined ? (
          leftHold
        ) : (
          // The gem stays canon blue; the accent is the light inside it.
          <mesh
            position={[0, -0.05, 0.034]}
            rotation={[0.3, 0.4, 0]}
            scale={[0.036, 0.05, 0.036]}
            geometry={unitIcosahedron(0)}
            castShadow
            receiveShadow
          >
            <Surface color="#2f7fe8" finish="glass" {...glow(color, active, 1.1)} />
          </mesh>
        )
      }
    >
      {/*
        Beanie: a squashed dome whose underside stops at y 0.765, above the
        eyes — a rounder dome fronts them at z 0.11 — and a folded brim that
        hides the join and sits clear of the brows, so hair shows beneath it.
      */}
      <Sphere
        position={[0, 0.84, -0.008]}
        radius={0.13}
        scale={[1, 0.58, 1]}
        segments={14}
        color={PETE_BEANIE}
        finish="fabric"
      />
      <Cylinder
        position={[0, 0.81, -0.008]}
        radiusTop={0.13}
        radiusBottom={0.134}
        height={0.04}
        segments={16}
        color={shade(PETE_BEANIE, -0.12)}
        finish="fabric"
      />
      {fine ? (
        <Sphere
          position={[0, 0.94, -0.008]}
          radius={0.03}
          segments={10}
          color={shade(PETE_BEANIE, 0.18)}
          finish="fabric"
        />
      ) : null}
      <Backpack
        size={[0.2, 0.24, 0.1]}
        y={SKELETON.chest - 0.01}
        body="#2a3f66"
        trim="#1c2a42"
        detail={detail}
      />
      {fine ? (
        <>
          {/* The plaid: two warp and two weft stripes across the chest, and the shirt's buttons. */}
          {([-1, 1] as const).map((side) => (
            <Box
              key={side}
              size={[0.018, 0.18, 0.006]}
              position={[side * 0.062, SKELETON.chest + 0.012, 0.077]}
              color={shade(PETE_FLANNEL, -0.3)}
              finish="fabric"
            />
          ))}
          {[0.44, 0.52].map((y) => (
            <Box
              key={y}
              size={[0.24, 0.016, 0.006]}
              position={[0, y, 0.077]}
              color={shade(PETE_FLANNEL, -0.3)}
              finish="fabric"
            />
          ))}
          {[0, 1, 2].map((index) => (
            <Sphere
              key={index}
              position={[0, SKELETON.chest + 0.04 - index * 0.045, 0.079]}
              radius={0.009}
              scale={[1, 1, 0.45]}
              segments={8}
              color="#efe6d0"
              finish="ceramic"
            />
          ))}
        </>
      ) : null}
      {children}
    </Character>
  );
}

/* ------------------------------------------------------------------ *
 * Dash
 * ------------------------------------------------------------------ */

const DASH_ORANGE = '#ff7a1a';
const DASH_BLACK = '#1f1f24';

export function Dash({
  scale = 1,
  detail,
  color,
  active,
  rig,
  leftHand,
  rightHand,
  mirror = false,
  children,
  ...rest
}: CastFigureProps) {
  const fine = detail === 'high';
  // Children pass through the rig untouched, so the satchel — the one thing on
  // him that is one-sided — is reflected here.
  const mx = mirror ? -1 : 1;
  return (
    <Character
      {...rest}
      rig={rig}
      mirror={mirror}
      detail={detail}
      scale={canon('dash', scale)}
      skin="#c98a5f"
      coat={DASH_ORANGE}
      sleeves={DASH_BLACK}
      trousers={DASH_BLACK}
      shoes="#2a2a30"
      hair="#2a1c14"
      eye="#4a5f70"
      tailored={false}
      leftHand={fixed(rig, leftHand, -1, [-0.16, 0.52, 0.25])}
      rightHand={fixed(rig, rightHand, 1, [0.16, 0.42, -0.22])}
    >
      {/*
        Helmet: the dome is centred high and squashed so its rim meets the skull
        at the brow — centred any lower the shell fronts the eyes at z 0.096.
      */}
      <Sphere
        position={[0, 0.83, -0.012]}
        radius={0.136}
        scale={[1, 0.58, 1.02]}
        segments={16}
        color={DASH_ORANGE}
        finish="ceramic"
      />
      <SoftBox
        size={[0.2, 0.014, 0.07]}
        radius={0.006}
        position={[0, 0.797, 0.115]}
        rotation={[0.25, 0, 0]}
        color={DASH_BLACK}
        finish="ceramic"
      />
      {fine ? (
        <>
          <SoftBox
            size={[0.03, 0.016, 0.14]}
            radius={0.006}
            position={[0, 0.9, -0.012]}
            color={DASH_BLACK}
            finish="ceramic"
          />
          {/* Ear guards, run up into the shell so they hang from its rim rather than float under it. */}
          {([-1, 1] as const).map((side) => (
            <SoftBox
              key={side}
              size={[0.02, 0.07, 0.07]}
              radius={0.008}
              position={[side * 0.116, 0.775, -0.01]}
              color={DASH_BLACK}
              finish="ceramic"
            />
          ))}
          {([-1, 1] as const).map((side) => (
            <SoftBox
              key={side}
              size={[0.09, 0.03, 0.1]}
              radius={0.012}
              position={[side * 0.14, SKELETON.shoulder + 0.03, 0]}
              color={DASH_BLACK}
              finish="fabric"
            />
          ))}
        </>
      ) : null}
      {/* Black hem band on the orange jacket. */}
      <SoftBox
        size={[0.25, 0.06, 0.152]}
        radius={0.024}
        position={[0, SKELETON.waist + 0.03, 0]}
        color={DASH_BLACK}
        finish="fabric"
      />
      {/* Satchel: strap over the right shoulder to a bag on the left hip. */}
      <Strap
        from={[mx * -0.13, 0.375]}
        to={[mx * 0.1, 0.575]}
        width={0.04}
        depth={0.012}
        z={0.082}
        color={DASH_BLACK}
      />
      {fine ? (
        <Strap
          from={[mx * -0.13, 0.375]}
          to={[mx * 0.1, 0.575]}
          width={0.04}
          depth={0.012}
          z={-0.082}
          color={DASH_BLACK}
        />
      ) : null}
      <SoftBox
        size={[0.13, 0.11, 0.055]}
        radius={0.02}
        position={[mx * -0.155, 0.32, 0.085]}
        color={DASH_BLACK}
        finish="fabric"
      />
      {fine ? (
        <SoftBox
          size={[0.134, 0.05, 0.014]}
          radius={0.006}
          position={[mx * -0.155, 0.35, 0.116]}
          color={DASH_ORANGE}
          finish="fabric"
        />
      ) : null}
      {/* Kids PD badge on the strap: a square, and at high a second square turned 45° under it for the star. */}
      <SoftBox
        size={[0.03, 0.03, 0.012]}
        radius={0.004}
        position={[mx * 0.008, 0.495, 0.091]}
        rotation={[0, 0, mx * -0.855]}
        color={color}
        finish="brass"
        {...glow(color, active)}
      />
      {fine ? (
        <Box
          size={[0.03, 0.03, 0.008]}
          position={[mx * 0.008, 0.495, 0.089]}
          rotation={[0, 0, mx * -0.855 + Math.PI / 4]}
          color={color}
          finish="brass"
          {...glow(color, active)}
        />
      ) : null}
      {children}
    </Character>
  );
}
