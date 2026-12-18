import { PALETTE, seededPick, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';
import { POST } from './cabinetry';
import { Bowl } from './crockeryAndShelves';

/* ------------------------------------------------------------------ *
 * Pan rail
 * ------------------------------------------------------------------ */

export function Pan({
  radius,
  depth,
  copper,
  seed,
  salt,
  immersive,
}: {
  radius: number;
  depth: number;
  copper: boolean;
  seed: string;
  salt: number;
  immersive: boolean;
}) {
  const shell = copper ? PALETTE.brass : PALETTE.iron;
  const rim = copper ? PALETTE.brassDark : PALETTE.steel;
  return (
    <group>
      <Cylinder
        position={[0, -depth / 2, 0]}
        radiusTop={radius}
        radiusBottom={radius * 0.88}
        height={depth}
        segments={14}
        color={shell}
        finish={copper ? 'brass' : 'iron'}
      />
      {/* Rolled rim, standing proud of the body. */}
      <Cylinder
        position={[0, 0.006, 0]}
        radiusTop={radius + 0.007}
        radiusBottom={radius + 0.004}
        height={0.014}
        segments={14}
        color={rim}
        finish={copper ? 'brass' : 'iron'}
        castShadow={false}
      />
      {/* Pale tinned interior — the contrast inside the mouth reads as a vessel. */}
      <Cylinder
        position={[0, -0.012, 0]}
        radiusTop={radius - 0.008}
        height={0.01}
        segments={14}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      {/* Handle: iron bar with a riveted collar where it meets the shell. */}
      <Box
        size={[0.04, 0.03, 0.03]}
        position={[radius + 0.012, -depth * 0.3, 0]}
        rotation={[0, 0, 0.5]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        rotation={[0, 0, Math.PI / 2 - 0.55]}
        position={[radius + 0.085, -depth * 0.3 + 0.055, 0]}
        radiusTop={0.013}
        radiusBottom={0.016}
        height={0.19}
        segments={6}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      {immersive
        ? [-1, 1].map((side) => (
            <Sphere
              key={side}
              position={[radius + 0.014, -depth * 0.3 + side * 0.012, side * 0.011]}
              radius={0.005}
              segments={6}
              color={PALETTE.steel}
              finish="iron"
              castShadow={false}
            />
          ))
        : null}
      {seededRange(seed, salt, 0, 1) > 0.6 ? (
        <Cylinder
          position={[0, 0.016, 0]}
          radiusTop={radius * 0.9}
          height={0.016}
          segments={14}
          color={rim}
          finish={copper ? 'brass' : 'iron'}
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

export function PanRail({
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
  const count =
    detail === 'high'
      ? Math.max(2, Math.min(8, Math.floor(width / 0.3)))
      : Math.max(2, Math.floor(width / 0.5));
  const railY = 1.52;
  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (width / 2 - 0.02), 0, 0.05]}>
          <Box
            size={[0.04, 0.15, 0.04]}
            position={[0, railY + 0.06, 0]}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
          <Box
            size={[0.06, 0.02, 0.06]}
            position={[0, railY + 0.14, -0.01]}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
        </group>
      ))}
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[0, railY, 0.05]}
        radiusTop={0.016}
        height={width}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
      />
      {Array.from({ length: count }, (_, index) => {
        const x =
          -width / 2 + (width * (index + 0.5)) / count + seededRange(seed, index + 70, -0.02, 0.02);
        const radius = seededRange(seed, index, 0.075, 0.115);
        const drop = seededRange(seed, index + 10, 0.17, 0.26);
        const copper = seededRange(seed, index + 90, 0, 1) > 0.42;
        return (
          <group key={index} position={[x, railY - drop, 0.05]}>
            {/* S-hook, reaching from the pan's rim up to the rail. */}
            <Cylinder
              position={[0, drop / 2, 0]}
              radiusTop={0.008}
              height={drop}
              segments={6}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
            <Cylinder
              rotation={[0, 0, 0.7]}
              position={[-0.012, drop - 0.004, 0]}
              radiusTop={0.008}
              height={0.04}
              segments={6}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
            <Pan
              radius={radius}
              depth={seededRange(seed, index + 50, 0.1, 0.15)}
              copper={copper}
              seed={seed}
              salt={index + 111}
              immersive={immersive}
            />
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Jar shelf
 * ------------------------------------------------------------------ */

export function JarShelf({
  width,
  seed,
  accent,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  accent: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const jars =
    detail === 'high'
      ? Math.max(3, Math.min(12, Math.floor(width / 0.2)))
      : Math.max(3, Math.floor(width / 0.38));
  const contents = [
    PALETTE.oakPale,
    PALETTE.leather,
    PALETTE.walnutDark,
    PALETTE.foliageDeep,
    PALETTE.brick,
  ];
  const shelfY = 1.38;
  /* Brackets follow the board's length rather than always being a pair. */
  const brackets = Math.max(2, Math.round(width / 0.9) + 1);
  return (
    <group>
      <Box
        size={[width, 0.035, 0.24]}
        position={[0, shelfY - 0.017, 0]}
        color={PALETTE.oak}
        finish="timber"
      />
      <Box
        size={[width, 0.016, 0.02]}
        position={[0, shelfY - 0.042, 0.118]}
        color={shade(PALETTE.oak, -0.22)}
        finish="timber"
        castShadow={false}
      />
      {Array.from({ length: brackets }, (_, index) => (
        <Box
          key={index}
          size={[0.03, 0.14, 0.16]}
          position={[
            -width / 2 + 0.07 + ((width - 0.14) * index) / (brackets - 1),
            shelfY - 0.09,
            -0.03,
          ]}
          rotation={[0.55, 0, 0]}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ))}
      {Array.from({ length: jars }, (_, index) => {
        const x =
          -width / 2 +
          (width * (index + 0.5)) / jars +
          seededRange(seed, index + 80, -0.012, 0.012);
        const radius = seededRange(seed, index, 0.045, 0.062);
        const body = seededRange(seed, index + 30, 0.11, 0.17);
        const fill = index === 1 ? accent : seededPick(seed, index + 60, contents);
        return (
          <group key={index} position={[x, shelfY, 0]}>
            {/* Glass body, shouldered neck, then a screw lid. */}
            <Cylinder
              position={[0, body / 2, 0]}
              radiusTop={radius}
              height={body}
              segments={12}
              color={PALETTE.glassCool}
              finish="glass"
              castShadow={false}
              opacity={0.34}
              depthWrite={false}
            />
            <Cylinder
              position={[0, body + 0.017, 0]}
              radiusTop={radius * 0.62}
              radiusBottom={radius}
              height={0.034}
              segments={12}
              color={PALETTE.glassCool}
              finish="glass"
              opacity={0.34}
              depthWrite={false}
              castShadow={false}
            />
            {/* Contents stop short of the neck, which is what says "jar". */}
            <Cylinder
              position={[0, body * 0.36, 0]}
              radiusTop={radius - 0.007}
              height={body * 0.66}
              segments={12}
              color={fill}
              finish="fabric"
              castShadow={false}
            />
            <Cylinder
              position={[0, body + 0.046, 0]}
              radiusTop={radius * 0.68}
              height={0.026}
              segments={12}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            {immersive ? (
              <Box
                size={[radius * 1.1, 0.03, 0.004]}
                position={[0, body * 0.42, radius - 0.002]}
                color={PALETTE.linen}
                finish="fabric"
                castShadow={false}
              />
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Prep table
 * ------------------------------------------------------------------ */

export function PrepTable({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const top = 0.86;
  const width = 0.92;
  const depth = 0.58;
  const topThick = 0.05;
  const apronTop = top - topThick;
  const legTop = apronTop + 0.01;
  const inset = 0.08;
  const legs: [number, number][] = [
    [-width / 2 + inset, -depth / 2 + inset],
    [width / 2 - inset, -depth / 2 + inset],
    [-width / 2 + inset, depth / 2 - inset],
    [width / 2 - inset, depth / 2 - inset],
  ];
  return (
    <group>
      {/* Tapered square legs — a 4-sided cylinder gives a real taper. */}
      {legs.map(([x, z]) => (
        <group key={`${x}:${z}`}>
          <Cylinder
            position={[x, legTop / 2, z]}
            rotation={[0, Math.PI / 4, 0]}
            radiusTop={0.072 * POST}
            radiusBottom={0.046 * POST}
            height={legTop}
            segments={4}
            color={PALETTE.oak}
            finish="timber"
          />
          <Box
            size={[0.05, 0.014, 0.05]}
            position={[x, 0.007, z]}
            color={PALETTE.walnutDark}
            finish="timber"
            castShadow={false}
          />
        </group>
      ))}
      {/* Apron rails set in from the edge, on all four sides. */}
      {[-1, 1].map((side) => (
        <Box
          key={`rail${side}`}
          size={[width - inset * 2, 0.08, 0.022]}
          position={[0, apronTop - 0.045, side * (depth / 2 - inset)]}
          color={PALETTE.oak}
          finish="timber"
          castShadow={false}
        />
      ))}
      {[-1, 1].map((side) => (
        <Box
          key={`end${side}`}
          size={[0.022, 0.08, depth - inset * 2]}
          position={[side * (width / 2 - inset), apronTop - 0.045, 0]}
          color={shade(PALETTE.oak, -0.06)}
          finish="timber"
          castShadow={false}
        />
      ))}
      {/* Slatted pot shelf. */}
      {[0, 1, 2].map((slat) => (
        <Box
          key={slat}
          size={[width - 0.16, 0.018, (depth - 0.2) / 3 - 0.02]}
          position={[0, 0.24, -depth / 2 + 0.1 + ((depth - 0.2) / 3) * (slat + 0.5)]}
          color={shade(PALETTE.oak, -0.1)}
          finish="timber"
          castShadow={false}
        />
      ))}
      {/* Scrubbed top: a core with plank lines proud of it. */}
      <Box
        size={[width, topThick - 0.014, depth]}
        position={[0, top - topThick + (topThick - 0.014) / 2, 0]}
        color={shade(PALETTE.oakLight, -0.2)}
        finish="timber"
      />
      {Array.from({ length: 4 }, (_, index) => (
        <Box
          key={index}
          size={[width - 0.008, 0.016, depth / 4 - 0.008]}
          position={[0, top - 0.008, -depth / 2 + (depth / 4) * (index + 0.5)]}
          color={shade(PALETTE.oakLight, seededRange(seed, index + 40, -0.11, 0.09))}
          finish="timber"
          castShadow={false}
        />
      ))}
      {detail === 'high' ? (
        <>
          <Bowl radius={0.12} color={PALETTE.plasterCool} position={[-0.24, top, 0.02]} />
          <Sphere
            position={[-0.24, top + 0.09, 0.02]}
            radius={0.085}
            segments={10}
            scale={[1, 0.5, 1]}
            color={PALETTE.oakPale}
            finish="fabric"
            castShadow={false}
          />
          <group position={[0.22, 0.25, 0]}>
            <SoftBox
              size={[0.3, 0.16, 0.28]}
              radius={0.05}
              position={[0, 0.08, 0]}
              color={PALETTE.oakPale}
              finish="fabric"
              castShadow={false}
            />
            <Box
              size={[0.3, 0.02, 0.28]}
              position={[0, 0.166, 0]}
              color={shade(PALETTE.oakPale, -0.16)}
              finish="fabric"
              castShadow={false}
            />
            {immersive ? (
              <Sphere
                position={[0.02, 0.19, 0]}
                radius={0.05}
                segments={10}
                color={PALETTE.ember}
                finish="fabric"
                castShadow={false}
              />
            ) : null}
          </group>
          {/* Rolling pin, off-axis. */}
          <group
            position={[0.2, top + 0.026, 0.16]}
            rotation={[0, seededRange(seed, 77, -0.5, 0.5), 0]}
          >
            <Cylinder
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.026}
              height={0.26}
              segments={10}
              color={PALETTE.oakPale}
              finish="polishedTimber"
              castShadow={false}
            />
            {[-1, 1].map((side) => (
              <Cylinder
                key={side}
                rotation={[0, 0, Math.PI / 2]}
                position={[side * 0.17, 0, 0]}
                radiusTop={0.011}
                height={0.08}
                segments={8}
                color={shade(PALETTE.oakPale, -0.14)}
                finish="polishedTimber"
                castShadow={false}
              />
            ))}
          </group>
        </>
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Besom and pail
 * ------------------------------------------------------------------ */

/**
 * The broom stood in the last clear slice of wall, and the pail in front of it.
 *
 * Both lean and stand on the floor rather than hanging, so the bare band from
 * the skirting to waist height has something in it; the pail is set forward
 * rather than beside so the pair only ever needs the width of one of them.
 */
export function BroomAndPail({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  /* Short in the handle and stood well back: the pan rail's lowest pan hangs at
     about 1.1m, and a besom that reaches past it would be threaded through it. */
  const lean = 0.15;
  return (
    <group>
      <group position={[0, 0, 0.16]} rotation={[lean, 0, seededRange(seed, 221, -0.06, 0.06)]}>
        <Cylinder
          position={[0, 0.62, 0]}
          radiusTop={0.014}
          radiusBottom={0.018}
          height={0.84}
          segments={7}
          color={PALETTE.oakPale}
          finish="polishedTimber"
        />
        <Cylinder
          position={[0, 0.14, 0]}
          radiusTop={0.052}
          radiusBottom={0.082}
          height={0.28}
          segments={9}
          color={shade(PALETTE.oakPale, -0.3)}
          finish="fabric"
        />
        {detail === 'high' ? (
          // Wire binding where the twigs are choked onto the handle.
          <Cylinder
            position={[0, 0.255, 0]}
            radiusTop={0.04}
            radiusBottom={0.044}
            height={0.022}
            segments={8}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
        ) : null}
      </group>

      {detail === 'high' ? (
        <group position={[0.07, 0, 0.42]} rotation={[0, seededRange(seed, 227, -0.4, 0.4), 0]}>
          <Cylinder
            position={[0, 0.12, 0]}
            radiusTop={0.128}
            radiusBottom={0.101}
            height={0.24}
            segments={12}
            color={PALETTE.steel}
            finish="iron"
          />
          <Cylinder
            position={[0, 0.234, 0]}
            radiusTop={0.132}
            radiusBottom={0.128}
            height={0.016}
            segments={12}
            color={shade(PALETTE.steel, 0.12)}
            finish="iron"
            castShadow={false}
          />
          {immersive ? (
            // Bail hooked over one lug and fallen against the side.
            <Cylinder
              rotation={[0, 0, 0.9]}
              position={[0.09, 0.19, 0]}
              radiusTop={0.006}
              height={0.2}
              segments={5}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          ) : null}
        </group>
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Overhead
 * ------------------------------------------------------------------ */

/**
 * Batterie de cuisine on a suspended iron rack, with the room's only lamp
 * hanging inside it.
 *
 * The kitchen was a ring of joinery around an empty middle: 421 meshes, every
 * one of them within touching distance of a wall, nothing at all between the
 * doorway and the far side of the room. That is why it read flat however much
 * detail went into the cabinets — perceived depth comes from something crossing
 * the space, and there was nothing to cross it.
 *
 * A rack does the job better than a pendant would. It is wide, so it occludes
 * different parts of the far wall as the camera moves; it is at head height,
 * where the height census found seventy-three meshes out of four hundred; and
 * every pan on it hangs at a slightly different drop, so the silhouette is
 * ragged rather than a bar. It also finally puts a light source in the one room
 * in the house with a range, a chimney hood and no emissive surface anywhere.
 */
export function PotRack({
  mount,
  seed,
  detail,
  immersive,
}: {
  mount: { ceiling: number; drop: number; y: number };
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const length = 0.94;
  const width = 0.34;
  const hooks = detail === 'high' ? 5 : 3;
  const railY = mount.y;

  return (
    <group>
      {/* Two drop rods rather than four: a rack this narrow hangs off its long
          axis, and four rods read as a cage. */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (length / 2 - 0.08), 0, 0]}>
          <Cylinder
            position={[0, mount.ceiling - 0.02, 0]}
            radiusTop={0.05}
            radiusBottom={0.04}
            height={0.04}
            segments={10}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
          <Cylinder
            position={[0, railY + mount.drop / 2, 0]}
            radiusTop={0.009}
            height={mount.drop}
            segments={6}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
        </group>
      ))}

      {/* The frame: two long bars, two ends, and cross members you see through
          from below — which is the angle a walker actually gets. */}
      {[-1, 1].map((side) => (
        <Cylinder
          key={`long${side}`}
          rotation={[0, 0, Math.PI / 2]}
          position={[0, railY, side * (width / 2)]}
          radiusTop={0.014}
          height={length}
          segments={8}
          color={PALETTE.iron}
          finish="iron"
        />
      ))}
      {[-1, 1].map((side) => (
        <Cylinder
          key={`end${side}`}
          rotation={[Math.PI / 2, 0, 0]}
          position={[side * (length / 2), railY, 0]}
          radiusTop={0.014}
          height={width}
          segments={8}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ))}

      {Array.from({ length: hooks }, (_, index) => {
        const x = -length / 2 + (length * (index + 0.5)) / hooks;
        const rodDrop = seededRange(seed, index + 210, 0.11, 0.2);
        const radius = seededRange(seed, index + 220, 0.07, 0.115);
        return (
          <group
            key={index}
            position={[x, railY - rodDrop, seededRange(seed, index + 230, -0.07, 0.07)]}
          >
            <Cylinder
              position={[0, rodDrop / 2, 0]}
              radiusTop={0.007}
              height={rodDrop}
              segments={6}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
            <Pan
              radius={radius}
              depth={seededRange(seed, index + 240, 0.09, 0.14)}
              copper={seededRange(seed, index + 250, 0, 1) > 0.5}
              seed={seed}
              salt={index + 260}
              immersive={immersive}
            />
          </group>
        );
      })}

      {/* Enamel shade slung under the middle of the rack. The glowing rim is
          what tells the eye this is a lamp and not another pan. */}
      <Cylinder
        position={[0, railY - 0.12, 0]}
        radiusTop={0.055}
        radiusBottom={0.17}
        height={0.14}
        segments={14}
        color={PALETTE.trim}
        finish="ceramic"
      />
      <Cylinder
        position={[0, railY - 0.188, 0]}
        radiusTop={0.172}
        radiusBottom={0.167}
        height={0.014}
        segments={14}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Sphere
        position={[0, railY - 0.215, 0]}
        radius={0.05}
        segments={10}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={2.2}
        finish="ceramic"
        castShadow={false}
      />
    </group>
  );
}
