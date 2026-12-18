import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, Sphere, Surface, type Vec3, unitTorus } from '../../primitives';
import type { RoomDetail } from '../../types';
import { TERRACOTTA, LEAF, LEAF_DEEP, Leaf, Pot } from './foliage';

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
export function PottingBench({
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
export function PotBoard({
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
