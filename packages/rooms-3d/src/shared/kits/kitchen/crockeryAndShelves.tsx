import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder } from '../../primitives';

/* ------------------------------------------------------------------ *
 * Crockery — rims, walls and feet. A plate is never a bare disc.
 * ------------------------------------------------------------------ */

function Plate({
  radius,
  color,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}: {
  radius: number;
  color: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <group position={position} rotation={rotation}>
      {/* Flared rim. */}
      <Cylinder
        radiusTop={radius}
        radiusBottom={radius * 0.82}
        height={0.013}
        segments={18}
        color={color}
        finish="ceramic"
        castShadow={false}
      />
      {/* Well, dropped into the rim so the eye reads a lip. */}
      <Cylinder
        position={[0, 0.0035, 0]}
        radiusTop={radius * 0.72}
        height={0.006}
        segments={16}
        color={shade(color, -0.07)}
        finish="ceramic"
        castShadow={false}
      />
      {/* Foot ring — the plate stands on this, not on its face. */}
      <Cylinder
        position={[0, -0.0125, 0]}
        radiusTop={radius * 0.44}
        height={0.012}
        segments={12}
        color={shade(color, -0.1)}
        finish="ceramic"
        castShadow={false}
      />
    </group>
  );
}

export function Bowl({
  radius,
  color,
  position,
}: {
  radius: number;
  color: string;
  position: [number, number, number];
}) {
  const h = radius * 0.82;
  return (
    <group position={position}>
      <Cylinder
        position={[0, 0.006, 0]}
        radiusTop={radius * 0.48}
        height={0.012}
        segments={12}
        color={shade(color, -0.1)}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.012 + h / 2, 0]}
        radiusTop={radius}
        radiusBottom={radius * 0.5}
        height={h}
        segments={16}
        color={color}
        finish="ceramic"
      />
      {/* Darker interior sunk below the rim: that gap is the wall thickness. */}
      <Cylinder
        position={[0, 0.012 + h * 0.6, 0]}
        radiusTop={radius - 0.009}
        radiusBottom={radius * 0.42}
        height={h * 0.66}
        segments={16}
        color={shade(color, -0.2)}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.012 + h - 0.004, 0]}
        radiusTop={radius + 0.003}
        radiusBottom={radius}
        height={0.009}
        segments={16}
        color={shade(color, 0.08)}
        finish="ceramic"
        castShadow={false}
      />
    </group>
  );
}

function Cup({
  color,
  position,
  rotationY,
  immersive,
}: {
  color: string;
  position: [number, number, number];
  rotationY: number;
  immersive: boolean;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Cylinder
        position={[0, 0.006, 0]}
        radiusTop={0.031}
        height={0.012}
        segments={10}
        color={shade(color, -0.08)}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.055, 0]}
        radiusTop={0.044}
        radiusBottom={0.033}
        height={0.086}
        segments={14}
        color={color}
        finish="ceramic"
      />
      <Cylinder
        position={[0, 0.094, 0]}
        radiusTop={0.0455}
        radiusBottom={0.0435}
        height={0.009}
        segments={14}
        color={shade(color, 0.09)}
        finish="ceramic"
        castShadow={false}
      />
      {immersive ? (
        <Cylinder
          position={[0, 0.09, 0]}
          radiusTop={0.036}
          height={0.006}
          segments={12}
          color={shade(color, -0.22)}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
      {/* Handle: two short bars making a C, in the same glaze as the body. */}
      <Cylinder
        rotation={[0, 0, -0.95]}
        position={[0.06, 0.078, 0]}
        radiusTop={0.007}
        height={0.046}
        segments={6}
        color={color}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        rotation={[0, 0, 0.95]}
        position={[0.06, 0.036, 0]}
        radiusTop={0.007}
        height={0.046}
        segments={6}
        color={color}
        finish="ceramic"
        castShadow={false}
      />
    </group>
  );
}

function Crockery({
  seed,
  width,
  y,
  detail,
  immersive,
}: {
  seed: string;
  width: number;
  y: number;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  if (detail === 'low') {
    // Grouped masses of different height and tone — never one flat slab.
    return (
      <group position={[0, y, 0]}>
        <Cylinder
          position={[-width * 0.3, 0.05, -0.01]}
          radiusTop={0.115}
          radiusBottom={0.098}
          height={0.1}
          segments={12}
          color={PALETTE.trim}
          finish="ceramic"
          castShadow={false}
        />
        <Cylinder
          position={[-width * 0.05, 0.042, 0.01]}
          radiusTop={0.088}
          radiusBottom={0.046}
          height={0.084}
          segments={12}
          color={PALETTE.plasterCool}
          finish="ceramic"
          castShadow={false}
        />
        <Cylinder
          position={[width * 0.16, 0.043, -0.02]}
          radiusTop={0.044}
          radiusBottom={0.033}
          height={0.086}
          segments={10}
          color={PALETTE.linen}
          finish="ceramic"
          castShadow={false}
        />
        <Cylinder
          position={[width * 0.31, 0.038, 0.02]}
          radiusTop={0.042}
          radiusBottom={0.032}
          height={0.076}
          segments={10}
          color={shade(PALETTE.linen, -0.1)}
          finish="ceramic"
          castShadow={false}
        />
      </group>
    );
  }

  const slots = Math.max(2, Math.floor(width / 0.34));
  return (
    <group>
      {Array.from({ length: slots }, (_, index) => {
        const x = -width / 2 + 0.14 + (index * (width - 0.28)) / Math.max(1, slots - 1);
        // One block of sixteen salts per slot. The offsets used to be `index +
        // 5/9/12/21/…` with an inner `index * 4 + plate` on top, and a shelf is
        // five or six slots wide — so slot 4's stack height and slot 0's plate
        // radius were the same hash, and the plate tones tracked the very roll
        // that had chosen what stood in the slot.
        const salt = index * 16;
        const kind = Math.floor(seededRange(seed, salt, 0, 3));
        const jitter = seededRange(seed, salt + 1, -0.03, 0.03);
        if (kind === 0) {
          // A short stack: only the top plate is fully modelled.
          const count = 2 + Math.floor(seededRange(seed, salt + 2, 0, 2.99));
          const radius = seededRange(seed, salt + 3, 0.105, 0.12);
          return (
            <group key={index} position={[x + jitter, y, -0.02]}>
              {Array.from({ length: count - 1 }, (_, plate) => (
                <Cylinder
                  key={plate}
                  position={[0, 0.008 + plate * 0.016, 0]}
                  radiusTop={radius}
                  radiusBottom={radius * 0.86}
                  height={0.014}
                  segments={16}
                  color={shade(PALETTE.trim, seededRange(seed, salt + 8 + plate, -0.07, 0.02))}
                  finish="ceramic"
                  castShadow={false}
                />
              ))}
              <Plate
                radius={radius}
                color={PALETTE.trim}
                position={[0, 0.023 + (count - 2) * 0.016, 0]}
                rotation={[0, seededRange(seed, salt + 4, -0.4, 0.4), 0]}
              />
            </group>
          );
        }
        if (kind === 1) {
          return (
            <Bowl
              key={index}
              radius={seededRange(seed, salt + 5, 0.082, 0.098)}
              color={PALETTE.plasterCool}
              position={[x + jitter, y, 0.005]}
            />
          );
        }
        return (
          <group key={index} position={[x + jitter, y, 0]}>
            <Cup
              color={PALETTE.linen}
              position={[-0.05, 0, -0.02]}
              rotationY={seededRange(seed, salt + 6, -0.6, 0.6)}
              immersive={immersive}
            />
            <Cup
              color={shade(PALETTE.linen, -0.09)}
              position={[0.06, 0, 0.03]}
              rotationY={seededRange(seed, salt + 7, 1.6, 2.8)}
              immersive={immersive}
            />
          </group>
        );
      })}
    </group>
  );
}

export function OpenShelves({
  width,
  seed,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const levels = [1.36, 1.72];
  /* A bracket every 0.9m or so — two of them under a shelf that now runs the
     length of the wall would be a board bending in the middle. */
  const brackets = Math.max(2, Math.round(width / 0.9) + 1);
  return (
    <group>
      {levels.map((y, index) => (
        <group key={y}>
          <Box
            size={[width, 0.036, 0.3]}
            position={[0, y - 0.018, 0]}
            color={PALETTE.oak}
            finish="timber"
          />
          {/* Front bead under the board and a plate groove on top. */}
          <Box
            size={[width, 0.018, 0.024]}
            position={[0, y - 0.045, 0.148]}
            color={shade(PALETTE.oak, -0.22)}
            finish="timber"
            castShadow={false}
          />
          {Array.from({ length: brackets }, (_, bracket) => (
            <Box
              key={bracket}
              size={[0.035, 0.17, 0.2]}
              position={[
                -width / 2 + 0.09 + ((width - 0.18) * bracket) / (brackets - 1),
                y - 0.12,
                -0.04,
              ]}
              rotation={[0.5, 0, 0]}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          ))}
          <Crockery
            seed={`${seed}-${index}`}
            width={width - 0.16}
            y={y}
            detail={detail}
            immersive={immersive}
          />
          {detail === 'high' ? (
            // One plate leaning on the wall behind the row, breaking the line.
            <Plate
              radius={0.125}
              color={shade(PALETTE.trim, -0.05)}
              position={[width * (index === 0 ? -0.36 : 0.34), y + 0.125, -0.11]}
              rotation={[1.42, 0, seededRange(seed, index + 60, -0.12, 0.12)]}
            />
          ) : null}
          {detail === 'high' && index === 1 ? (
            <>
              <Cylinder
                position={[width * 0.16, y - 0.062, 0.06]}
                radiusTop={0.006}
                height={0.055}
                segments={6}
                color={PALETTE.iron}
                finish="iron"
                castShadow={false}
              />
              <Cup
                color={PALETTE.linen}
                position={[width * 0.16 - 0.06, y - 0.186, 0.06]}
                rotationY={0}
                immersive={immersive}
              />
            </>
          ) : null}
        </group>
      ))}
    </group>
  );
}
