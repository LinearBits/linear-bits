import { PALETTE, seededPick, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Surface, unitTorus } from '../../primitives';
import type { RoomDetail } from '../../types';
import { IRON } from './workbench';

/** Pegboard hung with hand tools, each modelled to its own silhouette. */
export function Pegboard({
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
  const height = 0.92;
  const board = shade(PALETTE.oakPale, -0.18);
  const steel = PALETTE.steel;
  const slots = Math.max(3, Math.floor(width / 0.24));
  const step = width / slots;
  const kinds =
    detail === 'low'
      ? (['saw', 'hammer', 'spanner'] as const)
      : (['saw', 'hammer', 'chisels', 'spanner', 'driver', 'clamp'] as const);

  return (
    <group>
      <Box size={[width, height, 0.022]} position={[0, 0, 0]} color={board} finish="timber" />
      <Box
        size={[width + 0.05, 0.04, 0.04]}
        position={[0, height / 2 + 0.02, 0.008]}
        color={PALETTE.walnut}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[width + 0.05, 0.04, 0.04]}
        position={[0, -height / 2 - 0.02, 0.008]}
        color={PALETTE.walnut}
        finish="timber"
        castShadow={false}
      />

      {immersive
        ? Array.from({ length: slots * 4 }, (_, index) => {
            const column = index % slots;
            const row = Math.floor(index / slots);
            return (
              <Box
                key={`hole-${index}`}
                size={[0.015, 0.015, 0.005]}
                position={[
                  -width / 2 + step * (column + 0.5) + 0.06,
                  height / 2 - 0.1 - row * 0.22,
                  0.013,
                ]}
                color={shade(board, -0.45)}
                finish="timber"
                castShadow={false}
              />
            );
          })
        : null}

      {Array.from({ length: slots }, (_, index) => {
        const x = -width / 2 + step * (index + 0.5);
        const kind = seededPick(seed, index * 5 + 1, kinds);
        const tilt = seededRange(seed, index * 5 + 2, -0.07, 0.07);

        if (kind === 'saw') {
          return (
            <group key={index} position={[x, 0.04, 0.045]} rotation={[0, 0, tilt]}>
              {/* Blade tapering to the toe, with a dark toothed edge. */}
              <Box
                size={[0.1, 0.24, 0.006]}
                position={[0, -0.02, 0]}
                color={steel}
                finish="iron"
                castShadow={false}
              />
              <Box
                size={[0.068, 0.2, 0.006]}
                position={[-0.016, -0.235, 0]}
                color={shade(steel, 0.06)}
                finish="iron"
                castShadow={false}
              />
              <Box
                size={[0.014, 0.42, 0.008]}
                position={[-0.046, -0.11, 0]}
                color={shade(steel, -0.34)}
                finish="iron"
                castShadow={false}
              />
              {/* Closed D-handle: four bars, so the grip hole is really a hole. */}
              <group position={[0, 0.19, 0]}>
                <Box
                  size={[0.018, 0.1, 0.026]}
                  position={[-0.037, 0, 0]}
                  color={PALETTE.walnut}
                  finish="polishedTimber"
                  castShadow={false}
                />
                <Box
                  size={[0.018, 0.1, 0.026]}
                  position={[0.037, 0, 0]}
                  color={shade(PALETTE.walnut, -0.06)}
                  finish="polishedTimber"
                  castShadow={false}
                />
                <Box
                  size={[0.092, 0.024, 0.026]}
                  position={[0, 0.062, 0]}
                  color={PALETTE.walnut}
                  finish="polishedTimber"
                  castShadow={false}
                />
                <Box
                  size={[0.092, 0.024, 0.026]}
                  position={[0, -0.062, 0]}
                  color={shade(PALETTE.walnut, -0.1)}
                  finish="polishedTimber"
                  castShadow={false}
                />
              </group>
            </group>
          );
        }
        if (kind === 'hammer') {
          return (
            <group key={index} position={[x, 0.08, 0.045]} rotation={[0, 0, tilt]}>
              <Cylinder
                position={[0, -0.13, 0]}
                radiusTop={0.014}
                radiusBottom={0.019}
                height={0.31}
                segments={8}
                color={PALETTE.oakPale}
                finish="timber"
                castShadow={false}
              />
              {/* Head: striking face, eye, and a claw split into two prongs. */}
              <Cylinder
                position={[0.046, 0.035, 0]}
                rotation={[0, 0, Math.PI / 2]}
                radiusTop={0.021}
                radiusBottom={0.024}
                height={0.07}
                segments={10}
                color={shade(IRON, 0.14)}
                finish="iron"
                castShadow={false}
              />
              <Box
                size={[0.05, 0.046, 0.044]}
                position={[0.004, 0.035, 0]}
                color={IRON}
                finish="iron"
                castShadow={false}
              />
              {[-0.012, 0.012].map((z) => (
                <Box
                  key={`claw-${z}`}
                  size={[0.055, 0.017, 0.014]}
                  position={[-0.042, 0.05, z]}
                  rotation={[0, 0, 0.5]}
                  color={shade(IRON, -0.06)}
                  finish="iron"
                  castShadow={false}
                />
              ))}
            </group>
          );
        }
        if (kind === 'chisels') {
          return (
            <group key={index} position={[x, 0.09, 0.045]}>
              {[-0.055, 0, 0.055].map((offset, chisel) => (
                <group key={chisel} position={[offset, chisel === 1 ? 0.012 : 0, 0]}>
                  <Cylinder
                    position={[0, 0.07, 0]}
                    radiusTop={0.015}
                    radiusBottom={0.019}
                    height={0.1}
                    segments={8}
                    color={PALETTE.walnut}
                    finish="polishedTimber"
                    castShadow={false}
                  />
                  {/* Brass ferrule: the bright ring where handle meets tang. */}
                  <Cylinder
                    position={[0, 0.016, 0]}
                    radiusTop={0.017}
                    height={0.014}
                    segments={8}
                    color={PALETTE.brass}
                    finish="brass"
                    castShadow={false}
                  />
                  <Box
                    size={[0.019 + chisel * 0.006, 0.16, 0.006]}
                    position={[0, -0.07, 0]}
                    color={steel}
                    finish="iron"
                    castShadow={false}
                  />
                </group>
              ))}
            </group>
          );
        }
        if (kind === 'spanner') {
          return (
            <group key={index} position={[x, 0.03, 0.045]} rotation={[0, 0, tilt + 0.1]}>
              <Box size={[0.028, 0.2, 0.011]} color={steel} finish="iron" castShadow={false} />
              {/* Open jaw: a throat with two prongs and a real gap between them. */}
              <group position={[0, 0.115, 0]} rotation={[0, 0, -0.3]}>
                <Box size={[0.072, 0.026, 0.012]} color={steel} finish="iron" castShadow={false} />
                <Box
                  size={[0.019, 0.05, 0.012]}
                  position={[-0.026, 0.036, 0]}
                  color={steel}
                  finish="iron"
                  castShadow={false}
                />
                <Box
                  size={[0.019, 0.05, 0.012]}
                  position={[0.026, 0.036, 0]}
                  color={shade(steel, -0.06)}
                  finish="iron"
                  castShadow={false}
                />
              </group>
              {/* Ring end. */}
              <mesh
                scale={0.028}
                geometry={unitTorus(0.01 / 0.028, 5, 14)}
                position={[0, -0.125, 0]}
                rotation={[0, 0, 0.2]}
                castShadow={false}
                receiveShadow
              >
                <Surface color={shade(steel, -0.04)} finish="iron" />
              </mesh>
            </group>
          );
        }
        if (kind === 'driver') {
          return (
            <group key={index} position={[x, 0.07, 0.045]}>
              {[-0.045, 0.045].map((offset, driver) => (
                <group key={driver} position={[offset, driver * 0.028, 0]}>
                  <Cylinder
                    position={[0, 0.075, 0]}
                    radiusTop={0.013}
                    radiusBottom={0.021}
                    height={0.1}
                    segments={8}
                    color={driver === 0 ? PALETTE.leather : PALETTE.walnut}
                    finish="polishedTimber"
                    castShadow={false}
                  />
                  <Cylinder
                    position={[0, 0.02, 0]}
                    radiusTop={0.019}
                    height={0.013}
                    segments={8}
                    color={PALETTE.steel}
                    finish="iron"
                    castShadow={false}
                  />
                  <Cylinder
                    position={[0, -0.05, 0]}
                    radiusTop={0.006}
                    height={0.13}
                    segments={6}
                    color={steel}
                    finish="iron"
                    castShadow={false}
                  />
                  {/* Flattened tip. */}
                  <Box
                    size={[0.017, 0.022, 0.004]}
                    position={[0, -0.124, 0]}
                    color={shade(steel, -0.18)}
                    finish="iron"
                    castShadow={false}
                  />
                </group>
              ))}
            </group>
          );
        }
        // G-clamp: C-frame, screw rising to the anvil, swivel shoe, tommy bar.
        return (
          <group key={index} position={[x, 0.02, 0.05]} rotation={[0, 0, tilt]}>
            <Box
              size={[0.026, 0.2, 0.03]}
              position={[-0.05, 0, 0]}
              color={IRON}
              finish="iron"
              castShadow={false}
            />
            <Box
              size={[0.11, 0.026, 0.03]}
              position={[0, 0.087, 0]}
              color={IRON}
              finish="iron"
              castShadow={false}
            />
            <Box
              size={[0.11, 0.026, 0.03]}
              position={[0, -0.087, 0]}
              color={shade(IRON, 0.06)}
              finish="iron"
              castShadow={false}
            />
            <Cylinder
              position={[0.042, -0.048, 0]}
              radiusTop={0.009}
              height={0.09}
              segments={6}
              color={PALETTE.steel}
              finish="iron"
              castShadow={false}
            />
            <Cylinder
              position={[0.042, 0.002, 0]}
              radiusTop={0.017}
              height={0.014}
              segments={8}
              color={shade(PALETTE.steel, -0.14)}
              finish="iron"
              castShadow={false}
            />
            <Cylinder
              position={[0.042, -0.098, 0]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.006}
              height={0.09}
              segments={6}
              color={PALETTE.walnut}
              finish="timber"
              castShadow={false}
            />
          </group>
        );
      })}
    </group>
  );
}

/** Painted tool chest: proud drawer fronts, cup pulls, a mat on the lid. */
export function ToolChest({ accent, detail }: { accent: string; detail: RoomDetail }) {
  const width = 0.66;
  const height = 0.78;
  const depth = 0.44;
  const base = 0.09;
  const body = shade(accent, -0.3);
  const drawers = detail === 'low' ? 3 : 5;
  const step = (height - 0.06) / drawers;

  return (
    <group>
      {/* Plinth on castors, then the carcass, then a lipped top with a mat. */}
      <Box
        size={[width - 0.07, 0.055, depth - 0.07]}
        position={[0, base - 0.028, 0]}
        color={shade(accent, -0.46)}
        finish="paintedTrim"
      />
      <Box
        size={[width, height, depth]}
        position={[0, base + height / 2, 0]}
        color={body}
        finish="paintedTrim"
      />
      <Box
        size={[width + 0.034, 0.03, depth + 0.034]}
        position={[0, base + height + 0.015, 0]}
        color={shade(accent, -0.46)}
        finish="paintedTrim"
        castShadow={false}
      />
      <Box
        size={[width - 0.02, 0.01, depth - 0.02]}
        position={[0, base + height + 0.035, 0]}
        color={shade(PALETTE.iron, 0.06)}
        finish="fabric"
        castShadow={false}
      />

      {Array.from({ length: drawers }, (_, index) => {
        const y = base + 0.03 + step * (index + 0.5);
        return (
          <group key={index}>
            {/* Front stands proud of the carcass, with a shadow gap above it. */}
            <SoftBox
              size={[width - 0.03, step - 0.016, 0.024]}
              radius={0.007}
              position={[0, y, depth / 2 + 0.012]}
              color={shade(accent, -0.13)}
              finish="paintedTrim"
              castShadow={false}
            />
            <Box
              size={[width * 0.34, 0.05, 0.007]}
              position={[0, y, depth / 2 + 0.026]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Box
              size={[width * 0.28, 0.016, 0.02]}
              position={[0, y - 0.007, depth / 2 + 0.034]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          </group>
        );
      })}

      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Cylinder
            key={`castor-${sx}-${sz}`}
            position={[sx * (width / 2 - 0.08), 0.03, sz * (depth / 2 - 0.08)]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.03}
            height={0.022}
            segments={8}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
        )),
      )}

      {detail === 'high' ? (
        <>
          {/* Carry handles let into both ends. */}
          {[-1, 1].map((sx) => (
            <Box
              key={`grab-${sx}`}
              size={[0.016, 0.03, 0.16]}
              position={[sx * (width / 2 + 0.008), base + height - 0.12, 0]}
              color={PALETTE.steel}
              finish="iron"
              castShadow={false}
            />
          ))}
          {/* Oil can and a coffee tin left on the lid. */}
          <Cylinder
            position={[0.17, base + height + 0.095, -0.05]}
            radiusTop={0.05}
            height={0.1}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
          />
          <Cylinder
            position={[0.17, base + height + 0.155, -0.05]}
            radiusTop={0.008}
            radiusBottom={0.016}
            height={0.06}
            segments={8}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Box
            size={[0.2, 0.055, 0.13]}
            position={[-0.15, base + height + 0.068, 0.02]}
            color={PALETTE.steel}
            finish="iron"
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * Pillar drill: painted base and head, steel column, table wound up to it.
 *
 * What makes it read as a machine rather than a post is that you can see past
 * the column on both sides, the head is cantilevered forward so the chuck hangs
 * over the middle of the table, and there is still a piece under the bit.
 *
 * Nothing on it rises past 1.5 m on purpose. A real floor drill stands taller
 * than that, and at the range you pass it here the head would be in your face.
 */
export function PillarDrill({
  accent,
  seed,
  detail,
  immersive,
}: {
  accent: string;
  seed: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  /** How far forward of the column the chuck hangs; the table follows it. */
  const spindle = 0.19;
  /** Table wound to bench height, because that is where the work happens. */
  const tableY = 0.79;
  const enamel = shade(accent, -0.34);
  const cast = shade(IRON, 0.04);
  // Three spokes on the feed handle at high, one at low — a drill with no
  // handle at all stops reading as something you operate.
  const spokes = detail === 'low' ? [0.7] : [0.7, 0.7 + (Math.PI * 2) / 3, 0.7 + (Math.PI * 4) / 3];

  return (
    <group>
      <Box
        size={[0.36, 0.06, 0.4]}
        position={[0, 0.03, 0.04]}
        color={shade(accent, -0.44)}
        finish="paintedTrim"
      />
      {detail === 'high' ? (
        /* Rib cast across the base — what stops it reading as a floor tile. */
        <Box
          size={[0.1, 0.05, 0.3]}
          position={[0, 0.08, 0.04]}
          color={shade(accent, -0.4)}
          finish="paintedTrim"
          castShadow={false}
        />
      ) : null}

      <Cylinder
        position={[0, 0.69, 0]}
        radiusTop={0.037}
        height={1.26}
        segments={10}
        color={PALETTE.steel}
        finish="iron"
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.745, 0]}
          radiusTop={0.057}
          height={0.085}
          segments={10}
          color={cast}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      <Box size={[0.32, 0.032, 0.3]} position={[0, tableY, spindle]} color={cast} finish="iron" />

      <Box
        size={[0.19, 0.16, 0.44]}
        position={[0, 1.3, 0.12]}
        color={enamel}
        finish="paintedTrim"
      />
      {detail === 'high' ? (
        <>
          {/* Belt cover, rounded because it is a pressing rather than a casting. */}
          <SoftBox
            size={[0.19, 0.11, 0.34]}
            radius={0.03}
            position={[0, 1.435, 0.1]}
            color={shade(accent, -0.28)}
            finish="paintedTrim"
            castShadow={false}
          />
          {/* Motor slung off the back of the head, where the belt reaches it. */}
          <Cylinder
            position={[0, 1.32, -0.13]}
            radiusTop={0.072}
            height={0.2}
            segments={12}
            color={IRON}
            finish="iron"
          />
        </>
      ) : null}

      <Cylinder
        position={[0, 1.155, spindle]}
        radiusTop={0.023}
        height={0.13}
        segments={8}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, 1.048, spindle]}
        radiusTop={0.03}
        radiusBottom={0.024}
        height={0.085}
        segments={10}
        color={shade(PALETTE.steel, -0.16)}
        finish="iron"
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.955, spindle]}
          radiusTop={0.005}
          height={0.1}
          segments={6}
          color={shade(PALETTE.steel, -0.3)}
          finish="iron"
          castShadow={false}
        />
      ) : null}

      {detail === 'high' ? (
        <Cylinder
          position={[0.105, 1.155, spindle]}
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={0.024}
          height={0.06}
          segments={8}
          color={cast}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      {spokes.map((angle) => (
        <Cylinder
          key={`spoke-${angle}`}
          position={[0.115, 1.155 + Math.cos(angle) * 0.078, spindle + Math.sin(angle) * 0.078]}
          rotation={[angle, 0, 0]}
          radiusTop={0.0075}
          height={0.155}
          segments={6}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
      ))}

      {detail === 'high' ? (
        /* The piece that was being drilled when whoever works here walked out. */
        <group
          position={[
            seededRange(seed, 3, -0.05, 0.05),
            tableY + 0.029,
            spindle + seededRange(seed, 5, -0.03, 0.03),
          ]}
          rotation={[0, seededRange(seed, 7, -0.7, 0.7), 0]}
        >
          <Box
            size={[0.2, 0.026, 0.13]}
            color={shade(PALETTE.oakPale, seededRange(seed, 11, -0.16, 0.08))}
            finish="timber"
          />
          {immersive
            ? [-0.06, 0, 0.06].map((x) => (
                <Box
                  key={`bored-${x}`}
                  size={[0.014, 0.004, 0.014]}
                  position={[x, 0.014, 0]}
                  color={PALETTE.ebony}
                  finish="timber"
                  castShadow={false}
                />
              ))
            : null}
        </group>
      ) : null}
    </group>
  );
}

/**
 * Wall rack of cantilevered arms carrying sawn boards.
 *
 * Sized entirely from the run it is given: the arms are spaced to the run's
 * length and the boards span it, so a longer wall reads as more timber rather
 * than the same rack with a gap either side of it.
 */
export function LumberRack({
  width,
  seed,
  detail,
}: {
  width: number;
  seed: string;
  detail: RoomDetail;
}) {
  const armDepth = 0.24;
  const tiers = detail === 'low' ? [0.62, 1.16] : [0.5, 0.96, 1.42];
  const uprights = Math.max(2, Math.round(width / 0.95) + 1);
  const timber = shade(PALETTE.oakPale, -0.1);

  return (
    <group>
      {Array.from({ length: uprights }, (_, index) => {
        const x = -width / 2 + 0.07 + ((width - 0.14) * index) / (uprights - 1);
        return (
          <group key={`post-${index}`} position={[x, 0, 0]}>
            {/* Standard screwed flat to the wall, plus the arms hung off it. */}
            <Box size={[0.06, 1.62, 0.05]} position={[0, 0.81, 0.025]} color={IRON} finish="iron" />
            {tiers.map((y) => (
              <group key={y}>
                <Box
                  size={[0.045, 0.05, armDepth]}
                  position={[0, y, armDepth / 2 + 0.05]}
                  color={IRON}
                  finish="iron"
                />
                {/* Diagonal brace back to the standard — what stops an arm reading as a peg. */}
                <Box
                  size={[0.03, 0.02, 0.17]}
                  position={[0, y - 0.06, armDepth / 2 + 0.02]}
                  rotation={[0.62, 0, 0]}
                  color={shade(IRON, -0.1)}
                  finish="iron"
                  castShadow={false}
                />
                {detail === 'high' ? (
                  <Box
                    size={[0.03, 0.024, 0.03]}
                    position={[0, y + 0.036, armDepth + 0.038]}
                    color={shade(PALETTE.steel, -0.1)}
                    finish="iron"
                    castShadow={false}
                  />
                ) : null}
              </group>
            ))}
          </group>
        );
      })}
      {tiers.map((y, tier) => {
        const boards = detail === 'low' ? 1 : 2 + (tier % 2);
        return (
          <group key={`load-${y}`}>
            {Array.from({ length: boards }, (_, index) => (
              <Box
                key={index}
                size={[
                  width * seededRange(seed, tier * 7 + index, 0.66, 0.98),
                  0.036,
                  seededRange(seed, tier * 7 + index + 3, 0.075, 0.13),
                ]}
                position={[
                  seededRange(seed, tier * 7 + index + 5, -width * 0.1, width * 0.1),
                  y + 0.045 + index * 0.04,
                  armDepth * 0.42 + index * 0.075 + 0.06,
                ]}
                rotation={[0, seededRange(seed, tier * 7 + index + 11, -0.02, 0.02), 0]}
                color={shade(PALETTE.oakPale, seededRange(seed, tier * 7 + index + 13, -0.2, 0.1))}
                finish="timber"
              />
            ))}
          </group>
        );
      })}
      {detail === 'high'
        ? /* Offcuts stood on end under the bottom arm, where the rack meets floor. */
          Array.from({ length: 3 }, (_, index) => (
            <Box
              key={`stood-${index}`}
              size={[0.07, seededRange(seed, index * 16 + 620, 0.7, 1.14), 0.055]}
              position={[
                -width / 2 + 0.22 + index * 0.13,
                seededRange(seed, index * 16 + 621, 0.35, 0.57),
                armDepth * 0.4 + 0.05,
              ]}
              rotation={[0, 0, seededRange(seed, index * 16 + 622, -0.08, 0.08)]}
              color={shade(timber, seededRange(seed, index * 16 + 623, -0.18, 0.08))}
              finish="timber"
            />
          ))
        : null}
    </group>
  );
}
