import { PALETTE, seededPick, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';

/**
 * A coat on a hook. The parts that stop it reading as a slab: a collar band,
 * two sloped shoulder blocks meeting at the neck, a body that breaks into
 * chest / skirt / uneven hem, and sleeves that hang free with cuffs.
 */
function Coat({
  color,
  seed,
  salt,
  detail,
  immersive,
}: {
  color: string;
  seed: string;
  salt: number;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const light = shade(color, 0.13);
  const deep = shade(color, -0.12);
  return (
    <group
      rotation={[0, seededRange(seed, salt + 3, -0.14, 0.14), seededRange(seed, salt, -0.08, 0.08)]}
    >
      {/* Collar, sitting over the hook. */}
      <SoftBox
        size={[0.17, 0.06, 0.14]}
        radius={0.026}
        position={[0, -0.02, 0.012]}
        color={light}
        finish="fabric"
      />
      {/* Shoulders — the single cue that makes this a garment. */}
      {[-1, 1].map((side) => (
        <SoftBox
          key={side}
          size={[0.2, 0.1, 0.15]}
          radius={0.045}
          position={[side * 0.1, -0.085, 0.012]}
          rotation={[0, 0, side * 0.3]}
          color={color}
          finish="fabric"
        />
      ))}
      {/* Chest, skirt and a hem that hangs a little crooked. */}
      <SoftBox
        size={[0.36, 0.28, 0.16]}
        radius={0.06}
        position={[0, -0.26, 0.012]}
        color={color}
        finish="fabric"
      />
      <SoftBox
        size={[0.38, 0.4, 0.145]}
        radius={0.06}
        position={[0.005, -0.6, 0.012]}
        rotation={[0, 0, -0.03]}
        color={color}
        finish="fabric"
      />
      <SoftBox
        size={[0.36, 0.14, 0.13]}
        radius={0.05}
        position={[0.012, -0.86, 0.012]}
        rotation={[0.04, 0, -0.06]}
        color={deep}
        finish="fabric"
      />
      {/* Sleeves, hanging clear of the body, with cuffs. */}
      {[-1, 1].map((side) => (
        <group
          key={`sleeve${side}`}
          position={[side * 0.175, -0.14, 0.02]}
          rotation={[0.05, 0, side * 0.09]}
        >
          <SoftBox
            size={[0.115, 0.3, 0.12]}
            radius={0.05}
            position={[0, -0.16, 0]}
            color={shade(color, -0.05)}
            finish="fabric"
          />
          <SoftBox
            size={[0.1, 0.24, 0.105]}
            radius={0.044}
            position={[side * 0.014, -0.42, 0.012]}
            rotation={[0, 0, -side * 0.07]}
            color={deep}
            finish="fabric"
          />
          <Box
            size={[0.104, 0.035, 0.108]}
            position={[side * 0.02, -0.545, 0.014]}
            color={light}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ))}
      {/* Placket down the front. */}
      <Box
        size={[0.042, 0.66, 0.014]}
        position={[0.012, -0.45, 0.086]}
        color={light}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high'
        ? [-0.08, 0.09].map((x) => (
            <SoftBox
              key={x}
              size={[0.035, 0.36, 0.024]}
              radius={0.012}
              position={[x, -0.62, 0.078]}
              rotation={[0, 0, x * 0.6]}
              color={deep}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
      {immersive
        ? [0, 1, 2].map((index) => (
            <Sphere
              key={index}
              position={[0.012, -0.22 - index * 0.17, 0.096]}
              radius={0.011}
              segments={8}
              color={shade(color, -0.42)}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

export function CoatRail({
  width,
  accent,
  seed,
  detail,
  immersive,
}: {
  width: number;
  accent: string;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  /* Hooks stay a hand's width apart, so a longer board carries more of them. */
  const hooks = Math.max(3, Math.min(9, Math.round(width / 0.26)));
  const step = width / hooks;
  /* Coats hang on alternate hooks: how many depends on how long the rail is. */
  const coats = detail === 'high' ? Math.max(2, Math.min(4, Math.floor(hooks / 2))) : 1;
  return (
    <group>
      <Box
        size={[width, 0.17, 0.032]}
        position={[0, 1.66, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      {/* Moulded cap and a chamfered lower edge on the board. */}
      <Box
        size={[width, 0.035, 0.055]}
        position={[0, 1.755, 0.008]}
        color={shade(PALETTE.walnut, 0.12)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[width, 0.022, 0.045]}
        position={[0, 1.583, 0.006]}
        color={shade(PALETTE.walnut, -0.2)}
        finish="polishedTimber"
        castShadow={false}
      />
      {Array.from({ length: hooks }, (_, index) => {
        const x = -width / 2 + step * (index + 0.5);
        return (
          <group key={index} position={[x, 1.63, 0.016]}>
            {/* Back plate, arm and ball — a hook, not a peg. */}
            <Box
              size={[0.045, 0.075, 0.012]}
              position={[0, 0.01, 0.006]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Cylinder
              rotation={[Math.PI / 2, 0, 0]}
              position={[0, 0, 0.05]}
              radiusTop={0.012}
              radiusBottom={0.014}
              height={0.08}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
            />
            <Sphere
              position={[0, -0.028, 0.086]}
              radius={0.022}
              segments={10}
              color={PALETTE.brass}
              finish="brass"
            />
            {immersive
              ? [-0.026, 0.026].map((dy) => (
                  <Cylinder
                    key={dy}
                    rotation={[Math.PI / 2, 0, 0]}
                    position={[0, dy + 0.01, 0.013]}
                    radiusTop={0.005}
                    height={0.004}
                    segments={6}
                    color={PALETTE.brassDark}
                    finish="brass"
                    castShadow={false}
                  />
                ))
              : null}
          </group>
        );
      })}
      {Array.from({ length: coats }, (_, index) => {
        const hook = Math.round(((hooks - 1) * (index + 0.5)) / coats);
        const cloth = seededPick(seed, 120 + index, [
          accent,
          PALETTE.wool,
          PALETTE.walnutDark,
          PALETTE.leather,
        ]);
        return (
          <group key={index} position={[-width / 2 + step * (hook + 0.5), 1.6, 0.125]}>
            <Coat
              color={index === 0 ? accent : cloth}
              seed={seed}
              salt={7 + index * 4}
              detail={detail}
              immersive={immersive}
            />
          </group>
        );
      })}
    </group>
  );
}

/** A furled umbrella: canopy tapering to the ferrule, tie band, crook handle. */
function Umbrella({ cloth, immersive }: { cloth: string; immersive: boolean }) {
  return (
    <group>
      <Cylinder
        position={[0, 0.5, 0]}
        radiusTop={0.011}
        height={0.92}
        segments={8}
        color={PALETTE.oakLight}
        finish="timber"
      />
      {/* Canopy, rolled down tight to the shaft. */}
      <Cylinder
        position={[0, 0.63, 0]}
        radiusTop={0.024}
        radiusBottom={0.056}
        height={0.4}
        segments={10}
        color={cloth}
        finish="fabric"
      />
      {/* Tie band round the roll. */}
      <Cylinder
        position={[0, 0.7, 0]}
        radiusTop={0.037}
        radiusBottom={0.04}
        height={0.022}
        segments={10}
        color={shade(cloth, -0.34)}
        finish="fabric"
        castShadow={false}
      />
      {/* Ferrule and tip. */}
      <Cylinder
        position={[0, 0.86, 0]}
        radiusTop={0.01}
        radiusBottom={0.014}
        height={0.05}
        segments={8}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {immersive ? (
        <Cylinder
          position={[0, 0.9, 0]}
          radiusTop={0.004}
          radiusBottom={0.008}
          height={0.04}
          segments={6}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      {/* Crook handle. */}
      <Cylinder
        rotation={[0, 0, -0.8]}
        position={[0.026, 0.975, 0]}
        radiusTop={0.013}
        height={0.07}
        segments={8}
        color={PALETTE.oakLight}
        finish="timber"
        castShadow={false}
      />
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[0.062, 0.995, 0]}
        radiusTop={0.013}
        height={0.05}
        segments={8}
        color={PALETTE.oakLight}
        finish="timber"
        castShadow={false}
      />
      <Cylinder
        rotation={[0, 0, 0.7]}
        position={[0.084, 0.955, 0]}
        radiusTop={0.013}
        height={0.06}
        segments={8}
        color={shade(PALETTE.oakLight, -0.12)}
        finish="timber"
        castShadow={false}
      />
    </group>
  );
}

export function UmbrellaStand({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const count = detail === 'high' ? 3 : 1;
  return (
    <group>
      <Cylinder
        position={[0, 0.26, 0]}
        radiusTop={0.14}
        radiusBottom={0.13}
        height={0.44}
        segments={14}
        color={PALETTE.iron}
        finish="iron"
      />
      {/* Rolled rim over the body, and a plinth ring at the foot. */}
      <Cylinder
        position={[0, 0.482, 0]}
        radiusTop={0.148}
        radiusBottom={0.152}
        height={0.028}
        segments={14}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.03, 0]}
        radiusTop={0.152}
        radiusBottom={0.158}
        height={0.06}
        segments={14}
        color={PALETTE.brassDark}
        finish="brass"
      />
      {/* Drip tray inside, so the mouth is not a black hole. */}
      <Cylinder
        position={[0, 0.075, 0]}
        radiusTop={0.126}
        height={0.012}
        segments={14}
        color={shade(PALETTE.iron, -0.2)}
        finish="iron"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.35, 0]}
          radiusTop={0.143}
          radiusBottom={0.141}
          height={0.016}
          segments={14}
          color={shade(PALETTE.iron, 0.14)}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      {Array.from({ length: count }, (_, index) => {
        const tilt = seededRange(seed, 60 + index, -0.15, 0.15);
        const spin = seededRange(seed, 70 + index, 0, Math.PI);
        const cloth = seededPick(seed, 80 + index, [
          PALETTE.wool,
          PALETTE.walnutDark,
          PALETTE.leather,
        ]);
        return (
          <group key={index} position={[0, 0.085, 0]} rotation={[tilt, spin, tilt * 0.9]}>
            <Umbrella cloth={cloth} immersive={immersive} />
          </group>
        );
      })}
    </group>
  );
}

/** Boot: a proud sole with a separate heel under a vamp, shaft and turned cuff. */
function Boot({ seed, salt, tone }: { seed: string; salt: number; tone: string }) {
  return (
    <group rotation={[0, seededRange(seed, salt, -0.55, 0.55), 0]}>
      {/* Sole stands proud of the upper all round; the heel is its own block. */}
      <Box
        size={[0.108, 0.016, 0.285]}
        position={[0, 0.008, 0.012]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      <Box
        size={[0.098, 0.026, 0.085]}
        position={[0, 0.029, -0.078]}
        color={shade(PALETTE.ebony, 0.14)}
        finish="iron"
        castShadow={false}
      />
      {/* Toe and vamp. */}
      <SoftBox
        size={[0.092, 0.06, 0.155]}
        radius={0.028}
        position={[0, 0.048, 0.072]}
        color={tone}
        finish="fabric"
      />
      <SoftBox
        size={[0.096, 0.09, 0.105]}
        radius={0.034}
        position={[0, 0.076, -0.018]}
        color={tone}
        finish="fabric"
      />
      {/* Shaft, tipping back a little the way an empty boot does. */}
      <SoftBox
        size={[0.098, 0.22, 0.105]}
        radius={0.04}
        position={[0, 0.22, -0.055]}
        rotation={[0.07, 0, 0]}
        color={shade(tone, -0.06)}
        finish="fabric"
      />
      {/* Turned-over cuff and pull tab. */}
      <SoftBox
        size={[0.11, 0.05, 0.118]}
        radius={0.024}
        position={[0, 0.345, -0.067]}
        rotation={[0.07, 0, 0]}
        color={shade(tone, -0.28)}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[0.02, 0.05, 0.008]}
        position={[0, 0.372, -0.122]}
        color={shade(tone, -0.34)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

export function Boots({ seed }: { seed: string }) {
  return (
    <group>
      <group position={[-0.1, 0, 0]}>
        <Boot seed={seed} salt={90} tone={PALETTE.leather} />
      </group>
      <group position={[0.11, 0, 0.05]}>
        <Boot seed={seed} salt={91} tone={shade(PALETTE.leather, -0.08)} />
      </group>
    </group>
  );
}

/**
 * Hall bench: the thing you sit on to pull your boots off, and the wall a hall
 * this size otherwise leaves completely bare. Turned legs under a slatted seat,
 * an apron rail, a boot rack below it and a folded rug thrown over one end.
 */
export function HallBench({
  width,
  accent,
  seed,
  detail,
  immersive,
}: {
  width: number;
  accent: string;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const seat = 0.46;
  const depth = 0.38;
  const slats = 3;
  const slat = (depth - 0.04) / slats;
  const legs: [number, number][] = [-1, 1].flatMap((sx) =>
    ([-1, 1] as const).map((sz): [number, number] => [
      sx * (width / 2 - 0.1),
      sz * (depth / 2 - 0.07),
    ]),
  );
  return (
    <group>
      {legs.map(([x, z]) => (
        <group key={`${x}:${z}`}>
          <Cylinder
            position={[x, (seat - 0.05) / 2, z]}
            radiusTop={0.036}
            radiusBottom={0.024}
            height={seat - 0.05}
            segments={10}
            color={PALETTE.walnut}
            finish="polishedTimber"
          />
          <Cylinder
            position={[x, 0.022, z]}
            radiusTop={0.03}
            radiusBottom={0.033}
            height={0.044}
            segments={10}
            color={shade(PALETTE.walnut, -0.18)}
            finish="polishedTimber"
            castShadow={false}
          />
        </group>
      ))}
      {/* Apron rails and the stretcher that stops it racking. */}
      {[-1, 1].map((side) => (
        <Box
          key={`apron${side}`}
          size={[width - 0.14, 0.06, 0.022]}
          position={[0, seat - 0.09, side * (depth / 2 - 0.07)]}
          color={PALETTE.walnut}
          finish="timber"
          castShadow={false}
        />
      ))}
      <Box
        size={[width - 0.16, 0.026, 0.026]}
        position={[0, 0.16, 0]}
        color={PALETTE.walnutDark}
        finish="timber"
        castShadow={false}
      />
      {/* Slatted seat, each board with its own grain. */}
      {Array.from({ length: slats }, (_, index) => (
        <Box
          key={index}
          size={[width, 0.03, slat - 0.012]}
          position={[0, seat - 0.015, -depth / 2 + 0.02 + slat * (index + 0.5)]}
          color={shade(PALETTE.walnut, seededRange(seed, 150 + index, -0.08, 0.12))}
          finish="polishedTimber"
        />
      ))}
      {detail === 'high' ? (
        <>
          {/* Folded rug over one end. */}
          <SoftBox
            size={[width * 0.36, 0.07, depth - 0.06]}
            radius={0.02}
            position={[-width * 0.28, seat + 0.035, 0]}
            rotation={[0, seededRange(seed, 156, -0.05, 0.05), 0]}
            color={accent}
            finish="fabric"
            castShadow={false}
          />
          <SoftBox
            size={[width * 0.33, 0.05, depth - 0.1]}
            radius={0.016}
            position={[-width * 0.28, seat + 0.09, 0.01]}
            rotation={[0, seededRange(seed, 157, -0.08, 0.08), 0]}
            color={shade(accent, -0.24)}
            finish="fabric"
            castShadow={false}
          />
          {/* Boots pushed underneath, out of the way of the door. */}
          <group position={[width * 0.24, 0, 0.02]} scale={0.94}>
            <Boots seed={`${seed}-bench`} />
          </group>
        </>
      ) : null}
      {immersive ? (
        <Sphere
          position={[width * 0.3, seat + 0.075, -0.02]}
          radius={0.075}
          segments={10}
          scale={[1.35, 0.5, 1.15]}
          color={shade(PALETTE.wool, -0.12)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}
