import type { ReactNode } from 'react';
import { PALETTE, seededRange, seededUnit, shade } from '../../materials';
import {
  Box,
  Cylinder,
  SoftBox,
  Sphere,
  Surface,
  type Vec3,
  unitIcosahedron,
  unitTorus,
} from '../../primitives';
import type { RoomDetail } from '../../types';
import { TERRACOTTA, LEAF, LEAF_DEEP, Vine, PottedPlant } from './foliage';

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
export function TreePlanter({ seed, detail }: { seed: string; detail: RoomDetail }) {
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
export function HangingBasket({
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
export function CaneChair({ accent, detail }: { accent: string; detail: RoomDetail }) {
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
export function TroughPlanter({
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
export function Trellis({
  width,
  seed,
  detail,
}: {
  width: number;
  seed: string;
  detail: RoomDetail;
}) {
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
 * Galvanised bucket with a hand brush standing in it — the thing that gets
 * carried in, used, and set down against the nearest wall rather than put
 * away, which is why it lives under the board and not in a cupboard.
 */
export function Bucket({ seed, detail }: { seed: string; detail: RoomDetail }) {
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
export function StormLantern({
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
