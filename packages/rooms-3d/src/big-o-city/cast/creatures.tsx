/**
 * Creatures — Gigabyte, Buffer, Buck Quackers and Badger.
 *
 * Gigabyte, Buffer and Badger stand as their official portraits. Their handles
 * are empty groups, so an anchor can still rotate a jaw, a leg or a pick
 * without a mesh to move. Buck Quackers has no portrait and stays a bespoke
 * body: feet on y = 0, facing +z, scaled from `CAST_HEIGHT`. `mirror` reflects
 * a position, never with a negative scale. Nothing in here calls `useFrame`.
 */

import * as THREE from 'three';
import { PALETTE, shade, type FinishName } from '../../shared/materials';
import { Cylinder, Ring, SoftBox, Sphere, type Vec3 } from '../../shared/primitives';
import { CAST_HEIGHT, type CastFigureProps } from './types';
import { PortraitStandee, PoseHandle } from './portraitStandee';

type Handle = (node: THREE.Group | null) => void;

type GigabyteHandles = {
  jaw?: Handle;
  tail?: Handle;
  arms?: readonly [Handle, Handle];
};

type BufferHandles = {
  legs?: readonly [Handle, Handle, Handle, Handle];
  neck?: Handle;
};

type BuckQuackersHandles = {
  head?: Handle;
  wings?: readonly [Handle, Handle];
};

type BadgerHandles = {
  head?: Handle;
  arms?: readonly [Handle, Handle];
  pick?: Handle;
};

export type GigabyteProps = CastFigureProps & { handles?: GigabyteHandles };
export type BufferProps = CastFigureProps & { handles?: BufferHandles };
export type BuckQuackersProps = CastFigureProps & { handles?: BuckQuackersHandles };
export type BadgerProps = CastFigureProps & { handles?: BadgerHandles };

/* ------------------------------------------------------------------ *
 * Shared parts
 * ------------------------------------------------------------------ */

type Emission = { emissive: string; emissiveIntensity: number };

function glow(color: string, active: boolean, strength = 1): Emission {
  return { emissive: color, emissiveIntensity: (active ? 1.05 : 0.18) * strength };
}

/** The body is authored at `authored` metres; the table decides what it stands. */
function canonScale(id: keyof typeof CAST_HEIGHT, authored: number, scale: number): number {
  return (CAST_HEIGHT[id]! / authored) * scale;
}

type Ellipsoid = { centre: Vec3; radii: Vec3 };
type Placement = { position: Vec3; rotation: Vec3 };

const clampUnit = (value: number) => Math.max(-1, Math.min(1, value));

/**
 * A point on the FRONT of an ellipsoid at a given x and y, lifted `lift` along
 * the outward normal, with the rotation that turns a flat feature's +z (its
 * face) along that normal.
 *
 * Every eye, ring, brow and button in this file is placed with this rather
 * than by eye, because a feature a few millimetres inside a skull vanishes
 * and one a few millimetres proud of it floats — the googly-eyed look
 * `character.tsx` warns about. Flat things get the rotation too: a ring laid
 * in the xy plane off-centre on a skull stands clear of it at its outer edge
 * by a centimetre, which at these sizes is the whole feature. The clamps keep
 * a point authored past the rim on the skin instead of producing NaN.
 */
function onSkin({ centre, radii }: Ellipsoid, x: number, y: number, lift = 0): Placement {
  const nx = (x - centre[0]!) / radii[0]!;
  const ny = (y - centre[1]!) / radii[1]!;
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  const normal = new THREE.Vector3(nx / radii[0]!, ny / radii[1]!, nz / radii[2]!).normalize();
  // Euler XYZ sends +z to (sin b, −sin a·cos b, cos a·cos b).
  return {
    position: [
      x + normal.x * lift,
      y + normal.y * lift,
      centre[2]! + radii[2]! * nz + normal.z * lift,
    ],
    rotation: [-Math.atan2(normal.y, normal.z), Math.asin(clampUnit(normal.x)), 0],
  };
}

function onFront(ellipsoid: Ellipsoid, x: number, y: number, lift = 0): Vec3 {
  return onSkin(ellipsoid, x, y, lift).position;
}

/** A cone standing on its base — spines, claws, a tail tip. */
function Spike({
  position,
  rotation = [0, 0, 0],
  radius,
  height,
  color,
  finish = 'fabric',
  segments = 8,
}: {
  position: Vec3;
  rotation?: Vec3;
  radius: number;
  height: number;
  color: string;
  finish?: FinishName;
  segments?: number;
}) {
  return (
    <Cylinder
      position={position}
      rotation={rotation}
      radiusTop={0}
      radiusBottom={radius}
      height={height}
      segments={segments}
      color={color}
      finish={finish}
    />
  );
}

/** Official portrait. Handle groups stay so the boulevard can keep posing them. */
export function Gigabyte({ handles, ...props }: GigabyteProps) {
  return (
    <PortraitStandee id="gigabyte" {...props}>
      <PoseHandle nodeRef={handles?.jaw} />
      <PoseHandle nodeRef={handles?.tail} />
      <PoseHandle nodeRef={handles?.arms?.[0]} />
      <PoseHandle nodeRef={handles?.arms?.[1]} />
      {props.children}
    </PortraitStandee>
  );
}

/** Official portrait. Handle groups stay so the monorail can keep posing them. */
export function Buffer({ handles, ...props }: BufferProps) {
  return (
    <PortraitStandee id="buffer" {...props}>
      {handles?.legs?.map((leg, index) => (
        <PoseHandle key={index} nodeRef={leg} />
      ))}
      <PoseHandle nodeRef={handles?.neck} />
      {props.children}
    </PortraitStandee>
  );
}

/** Official portrait. Handle groups stay so the shaft can keep posing them. */
export function Badger({ handles, ...props }: BadgerProps) {
  return (
    <PortraitStandee id="badger" {...props}>
      <PoseHandle nodeRef={handles?.head} />
      <PoseHandle nodeRef={handles?.arms?.[0]} />
      <PoseHandle nodeRef={handles?.arms?.[1]} />
      <PoseHandle nodeRef={handles?.pick} />
      {props.children}
    </PortraitStandee>
  );
}

/* ------------------------------------------------------------------ *
 * Buck Quackers — the detective duck, 0.5 m
 * ------------------------------------------------------------------ */

const DOWN = '#f4eedb';
const BILL = '#f39a2b';
const WEBBED = '#ee9330';
const TOP_HAT = '#17151a';
const HAT_BAND = '#8c6a2a';
const WAISTCOAT = '#d9a83a';
const COIN = '#f6c443';
const BUCK_AUTHORED = 0.5;

/** In head space: the head group sits at the base of the neck. */
const BUCK_HEAD: Ellipsoid = { centre: [0, 0.04, 0.005], radii: [0.075, 0.071, 0.0735] };
const BUCK_VEST: Ellipsoid = { centre: [0, 0.225, 0.012], radii: [0.118, 0.118, 0.1086] };

export function BuckQuackers({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  detail,
  color,
  active,
  mirror = false,
  handles,
  children,
}: BuckQuackersProps) {
  const fine = detail === 'high';
  const coinSide = mirror ? -1 : 1;
  return (
    <group
      position={position}
      rotation={rotation}
      scale={canonScale('buck-quackers', BUCK_AUTHORED, scale)}
    >
      {/* Bird legs on webbed feet. */}
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * 0.045, 0, 0]}>
          <Cylinder
            position={[0, 0.085, 0]}
            radiusTop={0.013}
            radiusBottom={0.012}
            height={0.1}
            segments={8}
            color={WEBBED}
            finish="ceramic"
          />
          <SoftBox
            size={[0.07, 0.018, 0.1]}
            radius={0.008}
            position={[0, 0.012, 0.03]}
            color={WEBBED}
            finish="ceramic"
          />
          {fine
            ? [-0.024, 0, 0.024].map((x) => (
                <Sphere
                  key={x}
                  position={[x, 0.012, 0.083]}
                  radius={0.012}
                  scale={[1, 0.6, 1.3]}
                  segments={8}
                  color={WEBBED}
                  finish="ceramic"
                />
              ))
            : null}
        </group>
      ))}

      <Sphere
        position={[0, 0.235, 0]}
        radius={0.115}
        scale={[1, 1.15, 0.95]}
        segments={16}
        color={DOWN}
        finish="fabric"
      />
      {/* The waistcoat is a gold shell over the front and flanks, set forward so the white of his back shows behind it. */}
      <Sphere
        position={BUCK_VEST.centre}
        radius={0.118}
        scale={[1, 1, 0.92]}
        segments={16}
        color={WAISTCOAT}
        finish="fabric"
      />
      {/* Shirt front in the V of the waistcoat, laid on the vest's own curve so its collar does not stand off the chest. */}
      <SoftBox
        size={[0.05, 0.07, 0.016]}
        radius={0.006}
        {...onSkin(BUCK_VEST, 0, 0.285, 0.002)}
        color={DOWN}
        finish="fabric"
      />
      {fine ? (
        <>
          {/* Brass at rest, lit in the accent when the locus is selected — the
              same idle-own-colour rule the belly plate and the screen follow,
              so a district never has to lay its own buttons over these. */}
          {[0.235, 0.2, 0.165].map((y) => (
            <Sphere
              key={y}
              position={onFront(BUCK_VEST, 0, y, 0.002)}
              radius={0.008}
              scale={[1, 1, 0.5]}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
              {...glow(color, active, 0.9)}
            />
          ))}
          <SoftBox
            size={[0.036, 0.022, 0.006]}
            radius={0.003}
            {...onSkin(BUCK_VEST, 0.055, 0.2, 0.001)}
            color={shade(WAISTCOAT, -0.14)}
            finish="fabric"
          />
        </>
      ) : null}
      <Spike
        position={[0, 0.2125, -0.139]}
        rotation={[-1.05, 0, 0]}
        radius={0.03}
        height={0.09}
        color={shade(DOWN, -0.08)}
      />
      <Cylinder
        position={[0, 0.37, 0.01]}
        radiusTop={0.036}
        radiusBottom={0.045}
        height={0.05}
        segments={10}
        color={DOWN}
        finish="fabric"
      />

      <group ref={handles?.head ?? null} position={[0, 0.39, 0.01]}>
        <Sphere
          position={BUCK_HEAD.centre}
          radius={0.075}
          scale={[1, 0.95, 0.98]}
          segments={16}
          color={DOWN}
          finish="fabric"
        />
        <SoftBox
          size={[0.065, 0.024, 0.085]}
          radius={0.01}
          position={[0, 0.02, 0.105]}
          color={BILL}
          finish="ceramic"
        />
        <SoftBox
          size={[0.056, 0.014, 0.07]}
          radius={0.006}
          position={[0, 0, 0.098]}
          color={shade(BILL, -0.15)}
          finish="ceramic"
        />
        {fine ? (
          <>
            {([-1, 1] as const).map((side) => (
              <Sphere
                key={side}
                position={[side * 0.012, 0.034, 0.13]}
                radius={0.004}
                segments={6}
                color={shade(BILL, -0.4)}
                finish="ceramic"
              />
            ))}
            {/* Each eye is a lens in the skull's tangent plane, with its pupil and brow in the same frame. */}
            {([-1, 1] as const).map((side) => (
              <group key={side} {...onSkin(BUCK_HEAD, side * 0.036, 0.058)}>
                <Sphere
                  radius={0.014}
                  scale={[1, 1, 0.55]}
                  segments={10}
                  color="#f3efe8"
                  finish="ceramic"
                />
                <Sphere
                  position={[0, 0, 0.0085]}
                  radius={0.007}
                  scale={[1, 1, 0.4]}
                  segments={8}
                  color="#1d1a17"
                  finish="ceramic"
                />
                {/* A brow cocked inward: proud, and slightly suspicious of your coins. */}
                <SoftBox
                  size={[0.03, 0.006, 0.008]}
                  radius={0.002}
                  position={[0, 0.019, 0.001]}
                  rotation={[0, 0, side * -0.25]}
                  color={shade(DOWN, -0.35)}
                  finish="fabric"
                />
              </group>
            ))}
          </>
        ) : null}
        {/* Top hat: brim, crown, band — wider than the skull, or it reads as a cap. */}
        <Cylinder
          position={[0, 0.1, 0]}
          radiusTop={0.1}
          height={0.012}
          segments={18}
          color={TOP_HAT}
          finish="fabric"
        />
        <Cylinder
          position={[0, 0.15, 0]}
          radiusTop={0.068}
          radiusBottom={0.064}
          height={0.09}
          segments={18}
          color={TOP_HAT}
          finish="fabric"
        />
        <Cylinder
          position={[0, 0.116, 0]}
          radiusTop={0.067}
          radiusBottom={0.067}
          height={0.016}
          segments={18}
          color={HAT_BAND}
          finish="brass"
        />
      </group>

      {/* Wings hang at the flanks; the coin rides the wing that holds it, so it moves when the wing does. */}
      {([-1, 1] as const).map((side, index) => (
        <group key={side} ref={handles?.wings?.[index] ?? null} position={[side * 0.1, 0.28, 0]}>
          <Sphere
            position={[side * 0.02, -0.05, 0.01]}
            radius={0.045}
            scale={[0.6, 1.4, 1]}
            segments={12}
            color={DOWN}
            finish="fabric"
          />
          {fine
            ? [-0.01, 0.014].map((z) => (
                <Sphere
                  key={z}
                  position={[side * 0.022, -0.108, z]}
                  radius={0.018}
                  scale={[0.5, 1, 0.8]}
                  segments={8}
                  color={shade(DOWN, -0.06)}
                  finish="fabric"
                />
              ))
            : null}
          {/* Pinched in the wing tip: its back face sits in the feathers, the rest shows below them. */}
          {side === coinSide ? (
            <group position={[side * 0.03, -0.1, 0.035]} rotation={[0.2, side * -0.3, 0]}>
              <Cylinder
                rotation={[Math.PI / 2, 0, 0]}
                radiusTop={0.028}
                height={0.008}
                segments={18}
                color={COIN}
                finish="brass"
                {...glow(color, active, 1.1)}
              />
              {fine ? (
                <Ring radius={0.026} tube={0.003} segments={20} color={shade(COIN, 0.2)} />
              ) : null}
            </group>
          ) : null}
        </group>
      ))}
      {children}
    </group>
  );
}
