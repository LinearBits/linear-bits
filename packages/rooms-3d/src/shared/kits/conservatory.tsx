/**
 * Conservatory / garden room kit.
 *
 * A glasshouse working room: a slatted potting bench with rolled-rim terracotta
 * pots, a galvanised soil tray and a trowel, a stone planter carrying a small
 * tree with a forking trunk and a clustered canopy, wire-hung baskets trailing
 * real vines, a cane armchair with a woven seat and a cushion, a watering can
 * with a rose, a vine climbing a trellis, a wall-hung pot board carrying a
 * cutting struck in a jam jar and a hand fork on its peg, a bucket with the
 * brush still in it, and a storm lantern for the one warm light.
 */

import type { ReactElement, ReactNode } from 'react';
import type { RoomPlacement } from '../types';
import { PALETTE, seededRange, seededUnit, shade } from '../materials';
import { Box, Cylinder, SoftBox, Sphere, Surface, type Vec3 } from '../primitives';
import { unitIcosahedron, unitTorus } from '../primitives';
import type { RoomDetail, RoomKitModule, RoomKitProps, RoomSurfaces } from '../types';
import { runAllocator } from '../floorPlan';
import {
  wallDistance,
  endCorner,
  wallFrame,
  wallHalf,
  wallRuns,
  type Run,
  type Side,
} from '../wallPlan';

const CORNER_KEYS = ['-1,-1', '1,-1', '1,1', '-1,1'] as const;

const TERRACOTTA = shade(PALETTE.brick, 0.16);
const LEAF = PALETTE.foliage;
const LEAF_DEEP = PALETTE.foliageDeep;

/** Distance from the room centre to the wall plane a kit group is placed on. */

/** Stand a piece of furniture off the wall without it reaching the anchor square. */
function standoff(room: RoomPlacement, side: Side, halfDepth: number, preferred: number): number {
  return Math.max(0.1, Math.min(preferred, wallDistance(room, side) - 0.74 - halfDepth));
}

/** One leaf blade: a flattened ovoid growing out along +x from its stalk. */
function Leaf({
  position,
  rotation,
  length,
  tone,
}: {
  position?: Vec3;
  rotation?: Vec3;
  length: number;
  tone: string;
}) {
  return (
    <group {...(position ? { position } : {})} {...(rotation ? { rotation } : {})}>
      <Sphere
        position={[length * 0.5, 0, 0]}
        radius={length * 0.5}
        segments={6}
        scale={[1, 0.16, 0.58]}
        color={tone}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/** A vine: a chain of stem segments, each carrying leaves, curling as it goes. */
function Vine({
  segments,
  length,
  thickness,
  lean,
  leanStep,
  spin,
  leafLength,
  seed,
  salt,
  detail,
  alternate = false,
}: {
  segments: number;
  length: number;
  thickness: number;
  lean: number;
  leanStep: number;
  spin: number;
  leafLength: number;
  seed: string;
  salt: number;
  detail: RoomDetail;
  /** True for a climber, which weaves either side of vertical instead of curling one way. */
  alternate?: boolean;
}): ReactElement | null {
  if (segments <= 0) return null;
  const tone = shade(salt % 2 === 0 ? LEAF : LEAF_DEEP, seededRange(seed, salt + 2, -0.1, 0.12));
  return (
    <group rotation={[lean, spin + seededRange(seed, salt, -0.3, 0.3), 0]}>
      <Cylinder
        position={[0, length / 2, 0]}
        radiusTop={thickness * 0.82}
        radiusBottom={thickness}
        height={length}
        segments={5}
        color={shade(LEAF_DEEP, -0.06)}
        finish="fabric"
        castShadow={false}
      />
      <Leaf
        position={[0, length * 0.52, 0]}
        rotation={[0, seededRange(seed, salt + 1, -0.45, 0.45), 0.55]}
        length={leafLength}
        tone={tone}
      />
      {detail === 'high' ? (
        <Leaf
          position={[0, length * 0.84, 0]}
          rotation={[0, Math.PI + seededRange(seed, salt + 3, -0.45, 0.45), -0.4]}
          length={leafLength * 0.84}
          tone={shade(tone, -0.08)}
        />
      ) : null}
      <group position={[0, length, 0]}>
        <Vine
          segments={segments - 1}
          length={length * 0.88}
          thickness={thickness * 0.84}
          lean={leanStep}
          leanStep={alternate ? -leanStep : leanStep}
          spin={seededRange(seed, salt + 5, -0.25, 0.25)}
          leafLength={leafLength * 0.9}
          seed={seed}
          salt={salt + 7}
          detail={detail}
          alternate={alternate}
        />
      </group>
    </group>
  );
}

/** A small plant sitting in a pot: splayed stems, each with a blade or two. */
function PottedPlant({
  radius,
  baseY,
  seed,
  detail,
}: {
  radius: number;
  baseY: number;
  seed: string;
  detail: RoomDetail;
}) {
  const stems = detail === 'low' ? 2 : 3;
  return (
    <group position={[0, baseY, 0]}>
      {Array.from({ length: stems }, (_, index) => {
        // A private block of salts per stem. Written as `index + 3/5/7` the
        // blocks overlapped: with three stems the third stem's lean and the
        // first stem's length were the same hash, so the "variation" moved in
        // lockstep and the clump read as a repeat.
        const salt = index * 16;
        const spin = (index / stems) * Math.PI * 2 + seededUnit(seed, salt);
        const lean = seededRange(seed, salt + 1, 0.24, 0.62);
        const length = radius * seededRange(seed, salt + 2, 1.5, 2.4);
        const tone = shade(
          index % 2 === 0 ? LEAF : LEAF_DEEP,
          seededRange(seed, salt + 3, -0.1, 0.12),
        );
        return (
          <group key={index} rotation={[0, spin, 0]}>
            <group rotation={[lean, 0, 0]}>
              <Cylinder
                position={[0, length / 2, 0]}
                radiusTop={0.005}
                radiusBottom={0.008}
                height={length}
                segments={5}
                color={shade(LEAF_DEEP, -0.08)}
                finish="fabric"
                castShadow={false}
              />
              <Leaf
                position={[0, length * 0.94, 0]}
                rotation={[0, 0, -0.55]}
                length={radius * 1.15}
                tone={tone}
              />
              {detail === 'high' ? (
                <Leaf
                  position={[0, length * 0.58, 0]}
                  rotation={[0, Math.PI, 0.5]}
                  length={radius * 0.85}
                  tone={shade(tone, -0.1)}
                />
              ) : null}
            </group>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Terracotta pot: a tapered body on a small foot, a collar and a rolled rim
 * that stands proud of it, dark soil high in the pot or a shadowed interior
 * well down inside an empty one.
 */
function Pot({
  position,
  radius,
  height,
  seed,
  planted,
  tone = TERRACOTTA,
  rotationY = 0,
  detail,
}: {
  position: Vec3;
  radius: number;
  height: number;
  seed: string;
  planted?: boolean;
  tone?: string;
  rotationY?: number;
  detail: RoomDetail;
}) {
  const bodyHeight = height - 0.02;
  const rimHeight = Math.min(0.03, height * 0.18);
  const roll = Math.min(0.014, radius * 0.17);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.009, 0]}
          radiusTop={radius * 0.74}
          radiusBottom={radius * 0.79}
          height={0.018}
          segments={12}
          color={shade(tone, -0.2)}
          finish="ceramic"
        />
      ) : null}
      <Cylinder
        position={[0, bodyHeight / 2, 0]}
        radiusTop={radius}
        radiusBottom={radius * 0.7}
        height={bodyHeight}
        segments={12}
        color={tone}
        finish="ceramic"
      />
      <Cylinder
        position={[0, height - rimHeight / 2 - 0.012, 0]}
        radiusTop={radius * 1.05}
        radiusBottom={radius * 1.01}
        height={rimHeight}
        segments={12}
        color={shade(tone, 0.08)}
        finish="ceramic"
        castShadow={false}
      />
      <mesh
        scale={radius * 1.02}
        geometry={unitTorus(roll / (radius * 1.02), 5, 14)}
        position={[0, height - 0.008, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow
        receiveShadow
      >
        <Surface color={shade(tone, 0.18)} finish="ceramic" />
      </mesh>
      <Cylinder
        position={[0, planted ? height - 0.03 : height * 0.52, 0]}
        radiusTop={planted ? radius * 0.95 : radius * 0.84}
        height={0.016}
        segments={12}
        color={planted ? PALETTE.walnutDark : shade(tone, -0.52)}
        finish="plaster"
        castShadow={false}
      />
      {planted ? (
        <PottedPlant radius={radius} baseY={height - 0.026} seed={seed} detail={detail} />
      ) : null}
    </group>
  );
}

/** Galvanised watering can: tapered body, rolled rim, low-set spout with a rose. */
function WateringCan({
  position,
  rotationY,
  detail,
}: {
  position: Vec3;
  rotationY: number;
  detail: RoomDetail;
}) {
  const metal = shade(PALETTE.steel, -0.06);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Cylinder
        position={[0, 0.011, 0]}
        radiusTop={0.136}
        radiusBottom={0.128}
        height={0.022}
        segments={14}
        color={shade(metal, -0.2)}
        finish="iron"
      />
      <Cylinder
        position={[0, 0.165, 0]}
        radiusTop={0.113}
        radiusBottom={0.135}
        height={0.29}
        segments={14}
        color={metal}
        finish="iron"
      />
      <Cylinder
        position={[0, 0.115, 0]}
        radiusTop={0.128}
        radiusBottom={0.13}
        height={0.016}
        segments={14}
        color={shade(metal, -0.14)}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.302, 0]}
        radiusTop={0.1}
        height={0.008}
        segments={12}
        color={shade(metal, -0.5)}
        finish="iron"
        castShadow={false}
      />
      <mesh
        scale={0.114}
        geometry={unitTorus(0.012 / 0.114, 5, 14)}
        position={[0, 0.308, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow
        receiveShadow
      >
        <Surface color={shade(metal, 0.1)} finish="iron" />
      </mesh>

      {/* Spout: taken off low on the body so it can actually pour, then a neck and the rose. */}
      <Cylinder
        position={[0.222, 0.163, 0]}
        rotation={[0, 0, -0.85]}
        radiusTop={0.03}
        radiusBottom={0.045}
        height={0.3}
        segments={8}
        color={metal}
        finish="iron"
      />
      <Cylinder
        position={[0.386, 0.28, 0]}
        rotation={[0, 0, -1.16]}
        radiusTop={0.026}
        radiusBottom={0.03}
        height={0.12}
        segments={8}
        color={metal}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0.45, 0.306, 0]}
        rotation={[0, 0, -1.16]}
        radiusTop={0.056}
        radiusBottom={0.038}
        height={0.028}
        segments={12}
        color={shade(metal, 0.12)}
        finish="iron"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0.466, 0.313, 0]}
          rotation={[0, 0, -1.16]}
          radiusTop={0.05}
          radiusBottom={0.056}
          height={0.008}
          segments={12}
          color={shade(metal, -0.34)}
          finish="iron"
          castShadow={false}
        />
      ) : null}

      {/* Carrying arch over the top, grip handle at the back. */}
      <mesh
        scale={0.112}
        geometry={unitTorus(0.012 / 0.112, 5, 12, Math.PI)}
        position={[0, 0.3, 0]}
        rotation={[0, Math.PI / 2, 0]}
        castShadow
      >
        <Surface color={metal} finish="iron" />
      </mesh>
      <mesh
        scale={0.088}
        geometry={unitTorus(0.011 / 0.088, 5, 10, Math.PI)}
        position={[-0.116, 0.2, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow={false}
        receiveShadow
      >
        <Surface color={shade(metal, -0.08)} finish="iron" />
      </mesh>
    </group>
  );
}

/** Slatted potting bench with a soil tray, pots, a trowel and a seed tray. */
function PottingBench({
  length,
  seed,
  accent,
  detail,
}: {
  length: number;
  seed: string;
  accent: string;
  detail: RoomDetail;
}) {
  const height = 0.86;
  const depth = 0.56;
  const timber = shade(PALETTE.oakPale, -0.08);
  const slats = detail === 'low' ? 3 : 5;
  const gap = 0.016;
  const slatDepth = (depth - gap * (slats - 1)) / slats;

  return (
    <group>
      {Array.from({ length: slats }, (_, index) => (
        <Box
          key={`slat-${index}`}
          size={[length, 0.032, slatDepth]}
          position={[0, height - 0.016, -depth / 2 + slatDepth / 2 + (slatDepth + gap) * index]}
          color={shade(timber, seededRange(seed, index, -0.12, 0.08))}
          finish="timber"
        />
      ))}
      <Box
        size={[length, 0.05, 0.05]}
        position={[0, height - 0.057, -depth / 2 + 0.025]}
        color={shade(timber, -0.18)}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[length, 0.05, 0.05]}
        position={[0, height - 0.057, depth / 2 - 0.025]}
        color={shade(timber, -0.18)}
        finish="timber"
        castShadow={false}
      />

      {/* Backboard with a narrow shelf on it. */}
      <Box
        size={[length, 0.32, 0.025]}
        position={[0, height + 0.16, -depth / 2 + 0.012]}
        color={shade(timber, -0.06)}
        finish="timber"
      />
      {detail === 'high' ? (
        <>
          <Box
            size={[length * 0.9, 0.022, 0.11]}
            position={[0, height + 0.24, -depth / 2 + 0.07]}
            color={shade(timber, -0.14)}
            finish="timber"
          />
          {[-0.3, 0.3].map((offset) => (
            <Cylinder
              key={`bracket-${offset}`}
              position={[length * offset, height + 0.2, -depth / 2 + 0.05]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.008}
              height={0.06}
              segments={5}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          ))}
        </>
      ) : null}

      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Box
            key={`leg-${sx}-${sz}`}
            size={[0.07, height - 0.03, 0.07]}
            position={[sx * (length / 2 - 0.08), (height - 0.03) / 2, sz * (depth / 2 - 0.07)]}
            color={shade(timber, -0.24)}
            finish="timber"
          />
        )),
      )}
      <Box
        size={[length - 0.1, 0.03, depth - 0.16]}
        position={[0, 0.28, 0]}
        color={shade(timber, -0.16)}
        finish="timber"
      />

      {/* Galvanised soil tray: body, rolled lip, soil mounded proud of it. */}
      <group position={[-length / 2 + Math.min(0.4, length * 0.3), height + 0.016, 0.02]}>
        <Box size={[0.42, 0.1, 0.32]} position={[0, 0.05, 0]} color={PALETTE.steel} finish="iron" />
        <Box
          size={[0.446, 0.018, 0.346]}
          position={[0, 0.096, 0]}
          color={shade(PALETTE.steel, 0.14)}
          finish="iron"
          castShadow={false}
        />
        <Box
          size={[0.38, 0.07, 0.28]}
          position={[0, 0.075, 0]}
          color={PALETTE.walnutDark}
          finish="plaster"
          castShadow={false}
        />
        {detail === 'high' ? (
          <>
            <Sphere
              position={[0.05, 0.11, 0.02]}
              radius={0.08}
              segments={9}
              scale={[1, 0.42, 0.9]}
              color={shade(PALETTE.walnutDark, 0.1)}
              finish="plaster"
              castShadow={false}
            />
            <group position={[-0.1, 0.12, -0.05]} rotation={[0, 0.6, 0.42]}>
              <Cylinder
                position={[0, 0.06, 0]}
                radiusTop={0.015}
                radiusBottom={0.019}
                height={0.1}
                segments={8}
                color={PALETTE.walnut}
                finish="polishedTimber"
                castShadow={false}
              />
              <Cylinder
                position={[0, 0.005, 0]}
                radiusTop={0.013}
                height={0.024}
                segments={8}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
              <Box
                size={[0.055, 0.13, 0.016]}
                position={[0, -0.06, 0]}
                rotation={[0.22, 0, 0]}
                color={PALETTE.steel}
                finish="iron"
                castShadow={false}
              />
            </group>
          </>
        ) : null}
      </group>

      {/* Pots along the bench — different sizes, none of them square to the edge. */}
      <Pot
        position={[length / 2 - 0.2, height, -0.06]}
        radius={0.09}
        height={0.16}
        seed={`${seed}-p1`}
        planted
        detail={detail}
        rotationY={0.4}
      />
      {detail === 'high' ? (
        <>
          <Pot
            position={[length / 2 - 0.44, height, 0.11]}
            radius={0.07}
            height={0.12}
            seed={`${seed}-p2`}
            detail={detail}
            rotationY={-0.7}
          />
          <Pot
            position={[length / 2 - 0.35, height, -0.18]}
            radius={0.055}
            height={0.1}
            seed={`${seed}-p3`}
            detail={detail}
            rotationY={1.1}
          />

          {/* Seed tray with cell dividers. */}
          <group
            position={[0.02, height, 0.17]}
            rotation={[0, seededRange(seed, 19, -0.2, 0.2), 0]}
          >
            <Box
              size={[0.3, 0.062, 0.2]}
              position={[0, 0.031, 0]}
              color={shade(PALETTE.oakPale, -0.2)}
              finish="timber"
            />
            <Box
              size={[0.27, 0.03, 0.17]}
              position={[0, 0.05, 0]}
              color={PALETTE.walnutDark}
              finish="plaster"
              castShadow={false}
            />
            {[-0.05, 0.05].map((z) => (
              <Box
                key={`cell-${z}`}
                size={[0.27, 0.018, 0.008]}
                position={[0, 0.062, z]}
                color={shade(PALETTE.oakPale, -0.3)}
                finish="timber"
                castShadow={false}
              />
            ))}
            {Array.from({ length: 4 }, (_, index) => {
              const x = -0.1 + (index % 2) * 0.19 + seededRange(seed, index + 23, -0.02, 0.02);
              const z = -0.05 + Math.floor(index / 2) * 0.1;
              return (
                <group
                  key={`seed-${index}`}
                  position={[x, 0.065, z]}
                  rotation={[0, seededRange(seed, index + 29, 0, 3), 0]}
                >
                  <Cylinder
                    position={[0, 0.032, 0]}
                    radiusTop={0.004}
                    radiusBottom={0.007}
                    height={0.064}
                    segments={5}
                    color={shade(LEAF_DEEP, -0.06)}
                    finish="fabric"
                    castShadow={false}
                  />
                  <Leaf
                    position={[0, 0.062, 0]}
                    rotation={[0, 0, -0.6]}
                    length={0.05}
                    tone={LEAF}
                  />
                </group>
              );
            })}
          </group>

          {/* Ball of twine with a loose end. */}
          <group position={[-length / 2 + 0.12, height + 0.06, -0.19]}>
            <Sphere
              radius={0.058}
              segments={10}
              color={shade(PALETTE.linen, -0.1)}
              finish="fabric"
            />
            <Cylinder
              position={[0.06, -0.04, 0.03]}
              rotation={[0.3, 0, 1.2]}
              radiusTop={0.004}
              height={0.1}
              segments={5}
              color={shade(PALETTE.linen, -0.18)}
              finish="fabric"
              castShadow={false}
            />
          </group>
        </>
      ) : null}

      {/* Under-bench: watering can, spare pots, a nest of stacked pots. */}
      <WateringCan
        position={[-length / 2 + 0.3, 0.295, 0.0]}
        rotationY={seededRange(seed, 31, -0.4, 0.4)}
        detail={detail}
      />
      {detail === 'high' ? (
        <>
          <Pot
            position={[0.04, 0.295, -0.04]}
            radius={0.085}
            height={0.15}
            seed={`${seed}-p5`}
            detail={detail}
            rotationY={0.9}
          />
          <Pot
            position={[length / 2 - 0.26, 0.295, 0.07]}
            radius={0.075}
            height={0.13}
            seed={`${seed}-p6`}
            tone={shade(accent, -0.24)}
            detail={detail}
            rotationY={-0.3}
          />
          <group position={[length / 2 - 0.26, 0.295, -0.14]}>
            {[0, 1, 2].map((index) => (
              <Cylinder
                key={`nest-${index}`}
                position={[index * 0.004, 0.055 + index * 0.026, index * 0.005]}
                radiusTop={0.068}
                radiusBottom={0.048}
                height={0.11}
                segments={10}
                color={shade(TERRACOTTA, index * 0.05 - 0.06)}
                finish="ceramic"
                castShadow={index === 2}
              />
            ))}
          </group>
        </>
      ) : null}
    </group>
  );
}

/** One tapering limb; children are placed at its tip so forks nest naturally. */
function Branch({
  length,
  base,
  tip,
  tilt,
  spin,
  tone,
  children,
}: {
  length: number;
  base: number;
  tip: number;
  tilt: number;
  spin: number;
  tone: string;
  children?: ReactNode;
}) {
  return (
    <group rotation={[0, spin, 0]}>
      <group rotation={[tilt, 0, 0]}>
        <Cylinder
          position={[0, length / 2, 0]}
          radiusTop={tip}
          radiusBottom={base}
          height={length}
          segments={6}
          color={tone}
          finish="timber"
        />
        <group position={[0, length, 0]}>{children}</group>
      </group>
    </group>
  );
}

/**
 * One mass of foliage, clustered at a branch tip.
 *
 * Built at unit radius and scaled, not built AT the radius. Nine blobs each
 * asking for `icosahedronGeometry args={[radius, 0]}` uploaded nine buffers of
 * the same twenty triangles and gave `StaticBatch` nine singleton buckets — the
 * exact failure `unitIcosahedron`'s own docstring names, already fixed in the
 * landscape and never carried in here.
 */
function CanopyMass({
  position,
  radius,
  seed,
  salt,
}: {
  position: Vec3;
  radius: number;
  seed: string;
  salt: number;
}) {
  return (
    <mesh
      position={position}
      rotation={[seededRange(seed, salt, 0, 1), seededRange(seed, salt + 1, 0, 2), 0]}
      scale={radius}
      geometry={unitIcosahedron(0)}
      castShadow
      receiveShadow
    >
      <Surface
        color={shade(salt % 2 === 0 ? LEAF : LEAF_DEEP, seededRange(seed, salt + 2, -0.12, 0.14))}
        finish="fabric"
      />
    </mesh>
  );
}

/** Stone planter carrying a small tree: root flare, forking trunk, clustered canopy. */
function TreePlanter({ seed, detail }: { seed: string; detail: RoomDetail }) {
  const width = 0.66;
  const height = 0.5;
  const soilY = height + 0.09;
  const bark = PALETTE.walnut;

  const twig = (salt: number, spin: number) => (
    <Branch
      length={0.16}
      base={0.02}
      tip={0.012}
      tilt={seededRange(seed, salt, 0.4, 0.8)}
      spin={spin}
      tone={shade(bark, 0.08)}
    >
      <CanopyMass
        position={[0, 0.02, 0]}
        radius={seededRange(seed, salt + 1, 0.15, 0.21)}
        seed={seed}
        salt={salt + 2}
      />
      <CanopyMass
        position={[
          seededRange(seed, salt + 3, -0.12, 0.12),
          -0.08,
          seededRange(seed, salt + 4, -0.1, 0.1),
        ]}
        radius={seededRange(seed, salt + 5, 0.11, 0.16)}
        seed={seed}
        salt={salt + 6}
      />
    </Branch>
  );

  const limb = (salt: number, spin: number, tilt: number) => (
    <Branch length={0.27} base={0.042} tip={0.024} tilt={tilt} spin={spin} tone={bark}>
      {detail === 'high' ? (
        <>
          {twig(salt, 0.5)}
          {twig(salt + 11, 2.6)}
        </>
      ) : (
        <CanopyMass position={[0, 0.04, 0]} radius={0.22} seed={seed} salt={salt} />
      )}
    </Branch>
  );

  return (
    <group>
      <Box
        size={[width + 0.06, 0.07, width + 0.06]}
        position={[0, 0.035, 0]}
        color={shade(PALETTE.stoneLight, -0.18)}
        finish="stone"
      />
      <Box
        size={[width, height - 0.02, width]}
        position={[0, height / 2 + 0.06, 0]}
        color={shade(PALETTE.stoneLight, -0.04)}
        finish="stone"
      />
      <Box
        size={[width + 0.04, 0.03, width + 0.04]}
        position={[0, height + 0.055, 0]}
        color={shade(PALETTE.stoneLight, 0.04)}
        finish="stone"
        castShadow={false}
      />
      <Box
        size={[width + 0.08, 0.045, width + 0.08]}
        position={[0, height + 0.09, 0]}
        color={PALETTE.stoneLight}
        finish="stone"
      />
      <Box
        size={[width - 0.1, 0.05, width - 0.1]}
        position={[0, soilY + 0.005, 0]}
        color={PALETTE.walnutDark}
        finish="plaster"
        castShadow={false}
      />
      {detail === 'high'
        ? [0, 1].map((index) => (
            <Sphere
              key={`pebble-${index}`}
              position={[
                seededRange(seed, index + 41, -0.2, 0.2),
                soilY + 0.03,
                seededRange(seed, index + 43, -0.2, 0.2),
              ]}
              radius={seededRange(seed, index + 45, 0.03, 0.05)}
              segments={8}
              scale={[1, 0.6, 0.9]}
              color={shade(PALETTE.gravel, -0.12)}
              finish="stone"
              castShadow={false}
            />
          ))
        : null}

      <group position={[0, soilY + 0.02, 0]}>
        <Cylinder
          position={[0, 0.035, 0]}
          radiusTop={0.078}
          radiusBottom={0.108}
          height={0.07}
          segments={9}
          color={shade(bark, -0.1)}
          finish="timber"
        />
        <Branch length={0.34} base={0.078} tip={0.062} tilt={0.05} spin={0.3} tone={bark}>
          <Branch
            length={0.3}
            base={0.06}
            tip={0.044}
            tilt={-0.1}
            spin={0.9}
            tone={shade(bark, 0.05)}
          >
            {limb(3, 0.6, 0.52)}
            {limb(23, 0.6 + 2.5, 0.46)}
            {detail === 'high' ? (
              <CanopyMass position={[0, 0.16, 0]} radius={0.19} seed={seed} salt={61} />
            ) : (
              <CanopyMass position={[0, 0.12, 0]} radius={0.2} seed={seed} salt={61} />
            )}
          </Branch>
        </Branch>
      </group>
    </group>
  );
}

/** Basket on three wires, planted and trailing over the rim. */
function HangingBasket({
  position,
  ceiling,
  seed,
  detail,
}: {
  position: Vec3;
  ceiling: number;
  seed: string;
  detail: RoomDetail;
}) {
  const bowlY = ceiling - 0.72;
  const trails = detail === 'low' ? 2 : 3;
  return (
    <group position={position}>
      <Cylinder
        position={[0, ceiling - 0.03, 0]}
        radiusTop={0.035}
        height={0.05}
        segments={8}
        color={PALETTE.iron}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, ceiling - 0.13, 0]}
        radiusTop={0.006}
        height={0.15}
        segments={5}
        color={PALETTE.iron}
        finish="iron"
        castShadow={false}
      />
      <mesh
        scale={0.026}
        geometry={unitTorus(0.006 / 0.026, 4, 10)}
        position={[0, ceiling - 0.21, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow={false}
      >
        <Surface color={PALETTE.iron} finish="iron" />
      </mesh>
      {[0, 1, 2].map((index) => {
        const angle = (index / 3) * Math.PI * 2;
        const top = ceiling - 0.21;
        const drop = top - (bowlY + 0.08);
        const spread = 0.19;
        const splay = Math.atan2(spread, drop);
        return (
          <Cylinder
            key={index}
            position={[
              Math.cos(angle) * spread * 0.5,
              bowlY + 0.08 + drop / 2,
              Math.sin(angle) * spread * 0.5,
            ]}
            rotation={[-Math.sin(angle) * splay, 0, Math.cos(angle) * splay]}
            radiusTop={0.005}
            height={Math.hypot(drop, spread)}
            segments={5}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
        );
      })}
      <Cylinder
        position={[0, bowlY, 0]}
        radiusTop={0.21}
        radiusBottom={0.1}
        height={0.18}
        segments={14}
        color={shade(TERRACOTTA, -0.1)}
        finish="ceramic"
      />
      <mesh
        scale={0.214}
        geometry={unitTorus(0.014 / 0.214, 5, 16)}
        position={[0, bowlY + 0.086, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow
        receiveShadow
      >
        <Surface color={shade(TERRACOTTA, 0.14)} finish="ceramic" />
      </mesh>
      <Cylinder
        position={[0, bowlY + 0.07, 0]}
        radiusTop={0.2}
        height={0.02}
        segments={14}
        color={PALETTE.walnutDark}
        finish="plaster"
        castShadow={false}
      />
      {Array.from({ length: trails }, (_, index) => {
        const angle = (index / trails) * Math.PI * 2 + seededUnit(seed, index) * 2;
        return (
          <group
            key={index}
            position={[Math.cos(angle) * 0.17, bowlY + 0.08, Math.sin(angle) * 0.17]}
            rotation={[0, Math.PI / 2 - angle, 0]}
          >
            <Vine
              segments={detail === 'low' ? 2 : 3}
              length={0.19}
              thickness={0.011}
              lean={2.1}
              leanStep={0.42}
              spin={0}
              leafLength={0.085}
              seed={`${seed}-trail-${index}`}
              salt={index * 5}
              detail={detail}
            />
          </group>
        );
      })}
    </group>
  );
}

/** Cane armchair: continuous back stiles, a woven seat and a squab cushion. */
function CaneChair({ accent, detail }: { accent: string; detail: RoomDetail }) {
  const seat = 0.42;
  const backTop = 0.78;
  const cane = shade(PALETTE.oakPale, 0.06);
  const railY = seat - 0.025;
  const weave = detail === 'low' ? 2 : 4;

  return (
    <group>
      {/* Front legs stop at the seat; the back legs run on up as the stiles. */}
      {[-1, 1].map((sx) => (
        <Cylinder
          key={`front-${sx}`}
          position={[sx * 0.24, (railY - 0.02) / 2, 0.23]}
          radiusTop={0.023}
          radiusBottom={0.03}
          height={railY - 0.02}
          segments={8}
          color={cane}
          finish="timber"
        />
      ))}
      {[-1, 1].map((sx) => (
        <Cylinder
          key={`stile-${sx}`}
          position={[sx * 0.24, backTop / 2, -0.23]}
          radiusTop={0.021}
          radiusBottom={0.03}
          height={backTop}
          segments={8}
          color={cane}
          finish="timber"
        />
      ))}

      {/* Seat rails. */}
      {[-1, 1].map((sz) => (
        <Box
          key={`rail-z-${sz}`}
          size={[0.5, 0.04, 0.036]}
          position={[0, railY, sz * 0.23]}
          color={shade(cane, -0.1)}
          finish="timber"
        />
      ))}
      {[-1, 1].map((sx) => (
        <Box
          key={`rail-x-${sx}`}
          size={[0.036, 0.04, 0.42]}
          position={[sx * 0.24, railY, 0]}
          color={shade(cane, -0.1)}
          finish="timber"
        />
      ))}

      {/* Woven seat: strips crossing at two levels so the weave reads. */}
      {Array.from({ length: weave }, (_, index) => (
        <Box
          key={`weft-${index}`}
          size={[0.49, 0.01, 0.05]}
          position={[0, railY + 0.024, -0.17 + (0.34 / (weave - 1)) * index]}
          color={shade(cane, 0.08)}
          finish="fabric"
          castShadow={false}
        />
      ))}
      {Array.from({ length: weave }, (_, index) => (
        <Box
          key={`warp-${index}`}
          size={[0.05, 0.01, 0.41]}
          position={[-0.17 + (0.34 / (weave - 1)) * index, railY + 0.034, 0]}
          color={shade(cane, -0.02)}
          finish="fabric"
          castShadow={false}
        />
      ))}

      {/* Bent back hoop with a woven infill. */}
      <mesh
        scale={0.24}
        geometry={unitTorus(0.022 / 0.24, 6, 14, Math.PI)}
        position={[0, backTop - 0.02, -0.23]}
        castShadow
        receiveShadow
      >
        <Surface color={cane} finish="timber" />
      </mesh>
      {detail === 'high' ? (
        <>
          {[-0.12, 0, 0.12].map((x) => (
            <Cylinder
              key={`spindle-${x}`}
              position={[x, 0.6, -0.228]}
              radiusTop={0.012}
              height={0.37}
              segments={6}
              color={shade(cane, -0.04)}
              finish="timber"
              castShadow={false}
            />
          ))}
          {[0.56, 0.7].map((y) => (
            <Cylinder
              key={`back-rail-${y}`}
              position={[0, y, -0.234]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.011}
              height={0.46}
              segments={6}
              color={shade(cane, -0.12)}
              finish="timber"
              castShadow={false}
            />
          ))}
        </>
      ) : null}

      {/* Arms, each carried on a front post rather than floating. */}
      {[-1, 1].map((sx) => (
        <group key={`arm-${sx}`}>
          <Cylinder
            position={[sx * 0.25, 0.61, -0.035]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.019}
            height={0.39}
            segments={8}
            color={cane}
            finish="timber"
          />
          <Cylinder
            position={[sx * 0.25, 0.51, 0.16]}
            radiusTop={0.016}
            radiusBottom={0.02}
            height={0.22}
            segments={6}
            color={shade(cane, -0.06)}
            finish="timber"
            castShadow={false}
          />
        </group>
      ))}

      <SoftBox
        size={[0.46, 0.09, 0.42]}
        radius={0.038}
        smoothness={2}
        position={[0, seat + 0.06, 0.01]}
        color={accent}
        finish="fabric"
      />
      {detail === 'high' ? (
        <SoftBox
          size={[0.34, 0.1, 0.26]}
          radius={0.04}
          smoothness={2}
          position={[-0.04, 0.6, -0.16]}
          rotation={[0.55, 0.14, 0]}
          color={shade(PALETTE.linen, -0.04)}
          finish="fabric"
        />
      ) : null}
    </group>
  );
}

/**
 * Raised trough planter: a brick kerb with a stone coping, dark soil behind it,
 * a row of clumps and a vine trailing over the front edge.
 *
 * Every dimension comes from the wall run it is handed, so this is the piece
 * that actually spends the length a wider bay adds instead of leaving it bare.
 */
function TroughPlanter({
  width,
  seed,
  detail,
}: {
  width: number;
  seed: string;
  detail: RoomDetail;
}) {
  const depth = 0.38;
  const height = 0.34;
  const brick = shade(PALETTE.brick, -0.04);
  const coping = shade(PALETTE.stoneLight, -0.04);
  const wall = 0.06;
  const clumps = Math.max(2, Math.min(detail === 'low' ? 2 : 5, Math.round(width / 0.4)));

  return (
    <group>
      {/* Four kerb walls, so the trough is a box you can see into. */}
      {[-1, 1].map((sz) => (
        <Box
          key={`side-${sz}`}
          size={[width, height, wall]}
          position={[0, height / 2, sz * (depth / 2 - wall / 2)]}
          color={sz > 0 ? brick : shade(brick, -0.1)}
          finish="stone"
        />
      ))}
      {[-1, 1].map((sx) => (
        <Box
          key={`end-${sx}`}
          size={[wall, height, depth - wall * 2]}
          position={[sx * (width / 2 - wall / 2), height / 2, 0]}
          color={shade(brick, -0.06)}
          finish="stone"
        />
      ))}
      {/* Coping: the flat stone lip that makes it a planter, not a crate. */}
      {[-1, 1].map((sz) => (
        <Box
          key={`cope-${sz}`}
          size={[width + 0.03, 0.035, wall + 0.035]}
          position={[0, height + 0.017, sz * (depth / 2 - wall / 2)]}
          color={coping}
          finish="stone"
          castShadow={false}
        />
      ))}
      {[-1, 1].map((sx) => (
        <Box
          key={`cope-end-${sx}`}
          size={[wall + 0.035, 0.035, depth + 0.03]}
          position={[sx * (width / 2 - wall / 2), height + 0.017, 0]}
          color={shade(coping, -0.06)}
          finish="stone"
          castShadow={false}
        />
      ))}
      {/* Soil, sitting a little below the coping. */}
      <Box
        size={[width - wall * 2, 0.06, depth - wall * 2]}
        position={[0, height - 0.05, 0]}
        color={PALETTE.walnutDark}
        finish="plaster"
        castShadow={false}
      />

      {Array.from({ length: clumps }, (_, index) => (
        <group
          key={`clump-${index}`}
          position={[
            -width / 2 + 0.12 + ((width - 0.24) * index) / Math.max(1, clumps - 1),
            0,
            seededRange(seed, index + 3, -0.05, 0.05),
          ]}
        >
          <PottedPlant
            radius={seededRange(seed, index + 11, 0.085, 0.125)}
            baseY={height - 0.03}
            seed={`${seed}-clump-${index}`}
            detail={detail}
          />
        </group>
      ))}

      {detail === 'high'
        ? [-1, 1].map((sx) => (
            <group
              key={`trail-${sx}`}
              position={[sx * width * 0.3, height - 0.02, depth / 2 - 0.02]}
            >
              <Vine
                segments={3}
                length={0.11}
                thickness={0.011}
                lean={Math.PI * 0.56}
                leanStep={0.16}
                spin={sx > 0 ? 0.4 : -0.6}
                leafLength={0.11}
                seed={`${seed}-trail`}
                salt={sx > 0 ? 4 : 13}
                detail={detail}
              />
            </group>
          ))
        : null}
    </group>
  );
}

/** Wall trellis on spacer battens, with a vine climbing it. */
function Trellis({ width, seed, detail }: { width: number; seed: string; detail: RoomDetail }) {
  const height = 1.7;
  const uprights = Math.max(3, Math.round(width / 0.3));
  const rails = 5;
  const batten = shade(PALETTE.oakPale, -0.12);
  return (
    <group>
      {[-1, 1].map((sx) => (
        <Box
          key={`spacer-${sx}`}
          size={[0.04, 0.08, 0.03]}
          position={[sx * (width / 2 - 0.02), height - 0.12, -0.024]}
          color={shade(batten, -0.2)}
          finish="timber"
          castShadow={false}
        />
      ))}
      {Array.from({ length: uprights }, (_, index) => (
        <Box
          key={`up-${index}`}
          size={[0.02, height, 0.018]}
          position={[-width / 2 + (width / (uprights - 1)) * index, height / 2, 0]}
          color={batten}
          finish="timber"
          castShadow={false}
        />
      ))}
      {Array.from({ length: rails }, (_, index) => (
        <Box
          key={`rail-${index}`}
          size={[width, 0.02, 0.018]}
          position={[0, (height / (rails - 1)) * index + 0.01, 0.014]}
          color={shade(batten, 0.06)}
          finish="timber"
          castShadow={false}
        />
      ))}
      {[-1, 1].map((sx) => (
        <group key={`vine-${sx}`} position={[sx * width * 0.22, 0.02, 0.07]}>
          <Vine
            segments={detail === 'low' ? 2 : 4}
            length={0.4}
            thickness={0.016}
            lean={sx * 0.18}
            leanStep={sx * -0.3}
            spin={Math.PI / 2}
            leafLength={0.13}
            seed={`${seed}-${sx}`}
            salt={sx > 0 ? 2 : 9}
            detail={detail}
            alternate
          />
        </group>
      ))}
    </group>
  );
}

/**
 * Wall-hung pot board: a ledger batten, two boards carried on end cheeks, and
 * a peg rail under the lower one.
 *
 * The two boards straddle standing eye height on purpose — the lower one is a
 * surface you look down onto from 1.5 m, the upper one is read from beneath.
 * Everything else in a glasshouse happens at bench height or up in the roof,
 * and the band of wall between the two is exactly where a walker's face ends
 * up when they turn round.
 */
function PotBoard({
  width,
  seed,
  accent,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  // Enough gap to lift a 0.16 m pot out from under the upper board rather than
  // slide it, which is the only reason a shelf gap is ever this generous.
  const rise = 0.44;
  // Shallow for a shelf: the wire baskets hang 0.5 m off the wall and a deeper
  // board would have their rims in it.
  const depth = 0.19;
  /** Front face of the ledger — where both boards start. */
  const back = 0.024;
  const timber = shade(PALETTE.oakPale, -0.12);
  const pegs = detail === 'low' ? 0 : 2;
  const nested = detail === 'low' ? 2 : 3;
  const pegX = (index: number) => width * (index === 0 ? -0.24 : 0.24);

  return (
    <group>
      {/* The ledger it all hangs off, so the piece reads as screwed to the wall
          rather than floating in front of it. */}
      <Box
        size={[width, rise + 0.3, back]}
        position={[0, rise / 2 - 0.05, back / 2]}
        color={shade(timber, -0.22)}
        finish="timber"
      />
      <Box
        size={[width, 0.03, depth]}
        position={[0, -0.015, back + depth / 2]}
        color={timber}
        finish="timber"
      />
      <Box
        size={[width, 0.026, depth]}
        position={[0, rise - 0.013, back + depth / 2]}
        color={shade(timber, -0.04)}
        finish="timber"
      />
      {[-1, 1].map((sx) => (
        <Box
          key={`cheek-${sx}`}
          size={[0.022, rise + 0.12, depth]}
          position={[sx * (width / 2 - 0.011), rise / 2 - 0.01, back + depth / 2]}
          color={shade(timber, -0.14)}
          finish="timber"
          castShadow={false}
        />
      ))}
      {/* Lath along the top board's front edge, because a shelf you cannot see
          the top of is a shelf things walk off. */}
      {detail === 'high' ? (
        <Box
          size={[width - 0.05, 0.022, 0.014]}
          position={[0, rise + 0.011, back + depth - 0.007]}
          color={shade(timber, 0.06)}
          finish="timber"
          castShadow={false}
        />
      ) : null}
      {Array.from({ length: pegs }, (_, index) => (
        <Cylinder
          key={`peg-${index}`}
          position={[pegX(index), -0.09, back + 0.035]}
          rotation={[Math.PI / 2, 0, 0]}
          radiusTop={0.009}
          radiusBottom={0.013}
          height={0.07}
          segments={6}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ))}

      {/* Clean pots, upturned and nested — the way they are actually kept, and
          the only shape on the board that reads from the far side of the room. */}
      <group position={[-width * 0.27, rise, back + depth * 0.42]}>
        {Array.from({ length: nested }, (_, index) => (
          <Cylinder
            key={`nest-${index}`}
            position={[index * 0.004, 0.053 + index * 0.021, index * 0.005]}
            radiusTop={0.046}
            radiusBottom={0.07}
            height={0.106}
            segments={10}
            color={shade(TERRACOTTA, index * 0.05 - 0.08)}
            finish="ceramic"
            castShadow={index === nested - 1}
          />
        ))}
      </group>

      {detail === 'high'
        ? [0, 1, 2].map((index) => (
            <Cylinder
              key={`saucer-${index}`}
              position={[
                width * 0.04 + index * 0.003,
                rise + 0.008 + index * 0.014,
                back + depth * 0.44,
              ]}
              radiusTop={0.072}
              radiusBottom={0.062}
              height={0.015}
              segments={12}
              color={shade(TERRACOTTA, index * 0.04 - 0.14)}
              finish="ceramic"
              castShadow={index === 2}
            />
          ))
        : null}

      {/* A cutting struck in a jam jar: the thing on this wall that only pays
          off from half a metre, where the stem below the waterline shows. */}
      <group position={[width * 0.24, 0, back + depth * 0.44]}>
        <Cylinder
          position={[0, 0.055, 0]}
          radiusTop={0.043}
          radiusBottom={0.04}
          height={0.11}
          segments={12}
          color={PALETTE.glassCool}
          finish="glass"
          opacity={0.38}
          depthWrite={false}
          castShadow={false}
        />
        {detail === 'high' ? (
          <Cylinder
            position={[0, 0.037, 0]}
            radiusTop={0.038}
            height={0.064}
            segments={12}
            color={shade(PALETTE.glassCool, -0.22)}
            finish="glass"
            opacity={0.62}
            depthWrite={false}
            castShadow={false}
          />
        ) : null}
        <group rotation={[0, seededRange(seed, 5, 0, 3), 0]}>
          <group rotation={[0.22, 0, 0]}>
            <Cylinder
              position={[0, 0.1, 0]}
              radiusTop={0.005}
              radiusBottom={0.007}
              height={0.2}
              segments={5}
              color={shade(LEAF_DEEP, -0.04)}
              finish="fabric"
              castShadow={false}
            />
            <Leaf position={[0, 0.185, 0]} rotation={[0, 0, -0.5]} length={0.075} tone={LEAF} />
            {detail === 'high' ? (
              <Leaf
                position={[0, 0.128, 0]}
                rotation={[0, Math.PI, 0.45]}
                length={0.062}
                tone={shade(LEAF, -0.08)}
              />
            ) : null}
          </group>
        </group>
      </group>

      {detail === 'high' ? (
        <>
          {/* Seed packet left standing where it was opened. */}
          <group
            position={[width * 0.05, 0.056, back + depth * 0.34]}
            rotation={[0.26, seededRange(seed, 11, -0.5, 0.5), 0.07]}
          >
            <Box
              size={[0.082, 0.108, 0.006]}
              color={shade(PALETTE.linen, -0.04)}
              finish="plaster"
              castShadow={false}
            />
            <Box
              size={[0.058, 0.03, 0.002]}
              position={[0, 0.021, 0.004]}
              color={shade(accent, 0.1)}
              finish="plaster"
              castShadow={false}
            />
          </group>

          {/* Hand fork on the near peg: handle up, because that is the end with
              the hole in it. The other peg is left empty, as pegs always are. */}
          <group
            position={[pegX(0), -0.08, back + 0.05]}
            rotation={[0.16, 0, seededRange(seed, 17, -0.14, 0.14)]}
          >
            <Cylinder
              position={[0, -0.045, 0]}
              radiusTop={0.014}
              radiusBottom={0.017}
              height={0.09}
              segments={8}
              color={PALETTE.walnut}
              finish="polishedTimber"
              castShadow={false}
            />
            <Cylinder
              position={[0, -0.101, 0]}
              radiusTop={0.012}
              height={0.022}
              segments={8}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Box
              size={[0.052, 0.042, 0.012]}
              position={[0, -0.133, 0]}
              color={PALETTE.steel}
              finish="iron"
              castShadow={false}
            />
            {immersive
              ? [-1, 0, 1].map((tine) => (
                  <Box
                    key={`tine-${tine}`}
                    size={[0.008, 0.045, 0.009]}
                    position={[tine * 0.018, -0.177, 0]}
                    color={shade(PALETTE.steel, -0.1)}
                    finish="iron"
                    castShadow={false}
                  />
                ))
              : null}
          </group>
        </>
      ) : null}
    </group>
  );
}

/**
 * Galvanised bucket with a hand brush standing in it — the thing that gets
 * carried in, used, and set down against the nearest wall rather than put
 * away, which is why it lives under the board and not in a cupboard.
 */
function Bucket({ seed, detail }: { seed: string; detail: RoomDetail }) {
  const height = 0.29;
  const metal = shade(PALETTE.steel, -0.1);
  return (
    <group rotation={[0, seededRange(seed, 3, 0, 3), 0]}>
      <Cylinder
        position={[0, height / 2, 0]}
        radiusTop={0.145}
        radiusBottom={0.115}
        height={height}
        segments={14}
        color={metal}
        finish="iron"
      />
      <Cylinder
        position={[0, height - 0.012, 0]}
        radiusTop={0.153}
        radiusBottom={0.147}
        height={0.024}
        segments={14}
        color={shade(metal, 0.14)}
        finish="iron"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[0, 0.01, 0]}
            radiusTop={0.118}
            radiusBottom={0.124}
            height={0.02}
            segments={12}
            color={shade(metal, -0.24)}
            finish="iron"
            castShadow={false}
          />
          {/* Brush left standing in it, leaning on the rim — the only way a
              brush ever stands in a bucket. */}
          <group position={[0.05, height - 0.06, 0.02]} rotation={[0.1, 0.7, 0.34]}>
            <Cylinder
              position={[0, 0.1, 0]}
              radiusTop={0.014}
              radiusBottom={0.017}
              height={0.2}
              segments={7}
              color={PALETTE.walnut}
              finish="polishedTimber"
              castShadow={false}
            />
            <Box
              size={[0.058, 0.05, 0.05]}
              position={[0, -0.03, 0]}
              color={shade(PALETTE.oakPale, -0.28)}
              finish="fabric"
              castShadow={false}
            />
          </group>
        </>
      ) : null}
    </group>
  );
}

/** Storm lantern — the room's single warm light. */
function StormLantern({
  position,
  cast,
  detail,
}: {
  position: Vec3;
  cast: boolean;
  detail: RoomDetail;
}) {
  return (
    <group position={position}>
      <Cylinder
        position={[0, 0.02, 0]}
        radiusTop={0.075}
        radiusBottom={0.085}
        height={0.04}
        segments={12}
        color={PALETTE.brassDark}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.055, 0]}
        radiusTop={0.055}
        radiusBottom={0.068}
        height={0.035}
        segments={12}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <Box
        size={[0.11, 0.16, 0.11]}
        position={[0, 0.135, 0]}
        color={PALETTE.glassCool}
        finish="glass"
        opacity={0.42}
        depthWrite={false}
        castShadow={false}
      />
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Cylinder
            key={`post-${sx}-${sz}`}
            position={[sx * 0.055, 0.135, sz * 0.055]}
            radiusTop={0.008}
            height={0.17}
            segments={5}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
        )),
      )}
      <Cylinder
        position={[0, 0.238, 0]}
        radiusTop={0.03}
        radiusBottom={0.085}
        height={0.06}
        segments={12}
        color={PALETTE.brass}
        finish="brass"
      />
      <mesh
        scale={0.035}
        geometry={unitTorus(0.007 / 0.035, 5, 10)}
        position={[0, 0.3, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow={false}
      >
        <Surface color={PALETTE.brass} finish="brass" />
      </mesh>
      {detail === 'high' ? (
        <Cylinder
          position={[0.072, 0.062, 0]}
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={0.012}
          height={0.022}
          segments={6}
          color={shade(PALETTE.brass, -0.16)}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Sphere
        position={[0, 0.115, 0]}
        radius={0.035}
        segments={10}
        color={PALETTE.lampCore}
        emissive={PALETTE.ember}
        emissiveIntensity={2.4}
        finish="ceramic"
        castShadow={false}
      />
      {cast ? (
        <pointLight
          position={[0, 0.13, 0]}
          color={PALETTE.lampWarm}
          intensity={1.2}
          distance={3.2}
          decay={2}
        />
      ) : null}
    </group>
  );
}

const surfaces: RoomSurfaces = {
  floor: 'stone',
  wall: shade(PALETTE.glassCool, 0.44),
  wainscot: shade(PALETTE.brick, -0.04),
  ceiling: shade(PALETTE.glassCool, 0.56),
  grain: 'x',
};

function Kit({ room, locus, detail, immersive }: RoomKitProps) {
  const seed = room.locusId;
  const accent = locus.color;
  const halfWidth = wallDistance(room, 'west');
  const halfDepth = wallDistance(room, 'north');

  const runs = wallRuns(room, 1.0, 0.6);
  const { take, used, corners } = runAllocator(room, runs);

  const benchRun = take(0.86, 0.72);
  const treeRun = take(0.6, 0.42);
  const chairRun = take(0.6, 0.4);
  // A fourth pocket, once the room has one: the trough spans it end to end.
  const troughRun = take(0.9, 0.5);
  const troughWidth = troughRun ? Math.min(2.1, troughRun.length - 0.12) : 0;

  // Floor pots beside the tree, kept inside the tree's own run instead of a
  // flat +0.54 m that walked into whatever the next opening was.
  const potDir: 1 | -1 = treeRun && treeRun.center > 0 ? -1 : 1;
  const potSlack = treeRun ? treeRun.length / 2 - 0.42 : 0;
  const potX = potDir * Math.min(0.54, Math.max(0, potSlack - 0.18));

  const trellisRun =
    wallRuns(room, 1.9, 0.55).filter((run) => !run.open && run.side !== chairRun?.side)[0] ??
    wallRuns(room, 1.9, 0.55).filter((run) => !run.open)[0];

  // Low enough to look down onto from 1.5 m, high enough that the back of a
  // chair passes under it. The upper board and its pots want 0.6 m over that,
  // which is what drops the whole piece in a bay with a low eave.
  const boardY = Math.min(1.36, room.size.height - 1.0);
  /** Lowest thing on it: the tines of the hand fork hanging off its peg. */
  const boardFoot = boardY - 0.28;

  /**
   * The corners a piece of this half-length on this run reaches into — the same
   * margin `claim` uses, but asked rather than taken, because something hung
   * high enough shares a corner instead of owning it.
   */
  const reaches = (run: Run, halfLength: number): string[] => {
    const half = wallHalf(room, run.side);
    const reach = Math.min(halfLength, run.length / 2);
    return [
      ...(run.center - reach < -half + 0.44 ? [endCorner(run.side, -1)] : []),
      ...(run.center + reach > half - 0.44 ? [endCorner(run.side, 1)] : []),
    ];
  };

  // How tall each floor piece stands, so the board can tell what it passes over
  // from what it would grow into. In a bay with three doorways every pocket is
  // already spoken for at floor level, and hanging above one is the only way
  // the wall a walker turns round to find holds anything at all.
  const standing = [
    { run: benchRun, halfLength: 0.72, top: 1.26 }, // backboard, shelf, lantern
    { run: treeRun, halfLength: 0.42, top: 1.95 }, // canopy
    { run: chairRun, halfLength: 0.4, top: 1.02 }, // crown of the back hoop
    { run: troughRun, halfLength: 0.5, top: 0.8 }, // coping and the clumps in it
  ];
  const overhead = standing.flatMap((piece) =>
    piece.run && piece.top > boardFoot ? [{ run: piece.run, halfLength: piece.halfLength }] : [],
  );
  const blocked = new Set(overhead.flatMap((piece) => reaches(piece.run, piece.halfLength)));
  const boardFits = runs.filter(
    (run) =>
      // A cut-away side has no wall to hang joinery on, and the trellis is
      // already growing up whichever pocket it chose.
      !run.open &&
      run.length >= 0.72 &&
      !overhead.some((piece) => piece.run === run) &&
      !(
        trellisRun &&
        run.side === trellisRun.side &&
        Math.abs(run.center - trellisRun.center) < 0.5
      ) &&
      reaches(run, 0.42).every((key) => !blocked.has(key)),
  );
  // A wall nothing is stood against wins: the board answers a bare wall, and is
  // only a second layer on a busy one when there is no bare wall left.
  const dressed = new Set(standing.map((piece) => piece.run?.side));
  const boardRun = boardFits.find((run) => !dressed.has(run.side)) ?? boardFits[0];
  const boardWidth = boardRun ? Math.min(1.0, boardRun.length - 0.16) : 0;
  // The bucket goes under the board, but only where the board hangs over an
  // empty pocket, and then at the doorway end of it so it stays out of the
  // corner whatever is on the next wall has already turned into.
  const bucketX =
    boardRun && !used.has(boardRun)
      ? boardRun.center - Math.sign(boardRun.center || 1) * Math.max(0, boardRun.length / 2 - 0.3)
      : undefined;

  const free = CORNER_KEYS.filter((key) => !corners.has(key));
  // A bigger glasshouse carries more baskets, not the same two further apart.
  const basketKeys = [...free, ...CORNER_KEYS.filter((key) => !free.includes(key))].slice(
    0,
    detail === 'low' ? 1 : room.size.width * room.size.depth > 13 ? 3 : 2,
  );

  return (
    <group>
      {benchRun ? (
        <group
          position={wallFrame(room, benchRun.side).position}
          rotation={[0, wallFrame(room, benchRun.side).rotationY, 0]}
        >
          <group position={[benchRun.center, 0, standoff(room, benchRun.side, 0.28, 0.34)]}>
            <PottingBench
              length={Math.min(1.75, benchRun.length - 0.06)}
              seed={`${seed}-bench`}
              accent={accent}
              detail={detail}
            />
            <StormLantern position={[0.02, 0.86, -0.05]} cast={immersive} detail={detail} />
          </group>
        </group>
      ) : null}

      {treeRun ? (
        <group
          position={wallFrame(room, treeRun.side).position}
          rotation={[0, wallFrame(room, treeRun.side).rotationY, 0]}
        >
          <group position={[treeRun.center, 0, standoff(room, treeRun.side, 0.36, 0.42)]}>
            <group rotation={[0, seededRange(seed, 31, -0.4, 0.4), 0]}>
              <TreePlanter seed={`${seed}-tree`} detail={detail} />
            </group>
            {detail === 'high' && Math.abs(potX) > 0.34 ? (
              <>
                <Cylinder
                  position={[potX, 0.009, 0.2]}
                  radiusTop={0.175}
                  radiusBottom={0.16}
                  height={0.018}
                  segments={12}
                  color={shade(TERRACOTTA, -0.16)}
                  finish="ceramic"
                  castShadow={false}
                />
                <Pot
                  position={[potX, 0.014, 0.2]}
                  radius={0.14}
                  height={0.24}
                  seed={`${seed}-floorpot-a`}
                  planted
                  rotationY={0.6}
                  detail={detail}
                />
                <Pot
                  position={[potX * 0.82, 0, -0.16]}
                  radius={0.1}
                  height={0.18}
                  seed={`${seed}-floorpot-b`}
                  rotationY={-0.5}
                  detail={detail}
                />
              </>
            ) : null}
          </group>
        </group>
      ) : null}

      {chairRun ? (
        <group
          position={wallFrame(room, chairRun.side).position}
          rotation={[0, wallFrame(room, chairRun.side).rotationY, 0]}
        >
          <group
            position={[chairRun.center, 0, standoff(room, chairRun.side, 0.26, 0.42)]}
            rotation={[0, seededRange(seed, 41, -0.7, -0.2), 0]}
          >
            <CaneChair accent={accent} detail={detail} />
          </group>
        </group>
      ) : null}

      {troughRun ? (
        <group
          position={wallFrame(room, troughRun.side).position}
          rotation={[0, wallFrame(room, troughRun.side).rotationY, 0]}
        >
          <group position={[troughRun.center, 0, standoff(room, troughRun.side, 0.19, 0.25)]}>
            <TroughPlanter width={troughWidth} seed={`${seed}-trough`} detail={detail} />
          </group>
          {/* Spare pots nested at the end of the trough — only when the run is
              genuinely longer than the trough, never spilling past its end. */}
          {detail === 'high' && troughRun.length / 2 - troughWidth / 2 > 0.4 ? (
            <group
              position={[
                troughRun.center - Math.sign(troughRun.center || 1) * (troughWidth / 2 + 0.22),
                0,
                0.28,
              ]}
            >
              <Pot
                position={[0, 0, 0]}
                radius={0.13}
                height={0.22}
                seed={`${seed}-spare-a`}
                rotationY={0.4}
                detail={detail}
              />
              <Pot
                position={[0.01, 0.16, 0.01]}
                radius={0.125}
                height={0.21}
                seed={`${seed}-spare-b`}
                rotationY={-0.7}
                detail={detail}
              />
              <Pot
                position={[0.26, 0, -0.09]}
                radius={0.09}
                height={0.16}
                seed={`${seed}-spare-c`}
                rotationY={1.1}
                detail={detail}
              />
            </group>
          ) : null}
        </group>
      ) : null}

      {boardRun ? (
        <group
          position={wallFrame(room, boardRun.side).position}
          rotation={[0, wallFrame(room, boardRun.side).rotationY, 0]}
        >
          <group position={[boardRun.center, boardY, 0.02]}>
            <PotBoard
              width={boardWidth}
              seed={`${seed}-board`}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      ) : null}

      {boardRun && bucketX !== undefined ? (
        <group
          position={wallFrame(room, boardRun.side).position}
          rotation={[0, wallFrame(room, boardRun.side).rotationY, 0]}
        >
          <group position={[bucketX, 0, standoff(room, boardRun.side, 0.15, 0.24)]}>
            <Bucket seed={`${seed}-bucket`} detail={detail} />
          </group>
        </group>
      ) : null}

      {trellisRun && detail !== 'low' ? (
        <group
          position={wallFrame(room, trellisRun.side).position}
          rotation={[0, wallFrame(room, trellisRun.side).rotationY, 0]}
        >
          <group position={[trellisRun.center, 0.3, 0.045]}>
            {/* A trellis is a wall finish: it runs its pocket rather than
                stopping at a fixed 1.2 m with bare glass either side. */}
            <Trellis
              width={Math.min(1.9, trellisRun.length - 0.1)}
              seed={`${seed}-vine`}
              detail={detail}
            />
          </group>
        </group>
      ) : null}

      {basketKeys.map((key) => {
        const [cx = 0, cz = 0] = key.split(',').map(Number);
        return (
          <HangingBasket
            key={key}
            position={[cx * (halfWidth - 0.44), 0, cz * (halfDepth - 0.5)]}
            ceiling={room.size.height}
            seed={`${seed}-basket-${key}`}
            detail={detail}
          />
        );
      })}
    </group>
  );
}

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
