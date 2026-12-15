/**
 * Hall kit — the room the walk starts in.
 *
 * A hall has to say "front door" in one glance: a console against the long
 * wall with the day's letters on it, a mirror to check yourself in, coats on
 * hooks, boots kicked off underneath, an umbrella stand in the corner and a
 * clock ticking over the whole thing. The runner points the way in.
 *
 * Above that, at the height a walker actually looks: a bracketed shelf carrying
 * the porch lantern, a hat and a dropped glove, and the board by the door that
 * holds the keys and the cards you must not leave without.
 *
 * Every prop is modelled as its parts: a drawer front proud of the carcass with
 * a pull, a mirror plate with a bevelled border inside a gilt slip, a coat with
 * sloped shoulders and hanging sleeves, a boot with a shaft over a proud sole.
 */

import type { RoomPlacement } from '../types';
import { PALETTE, seededPick, seededRange, shade } from '../materials';
import { Box, Cylinder, Rug, SoftBox, Sphere } from '../primitives';
import type { KitLight, RoomKit, RoomKitModule, RoomSurfaces } from '../types';
import { overhead } from '../layout';
import { blockedHalf, clampX, fitOn, orderedWalls, type Wall } from '../layout';

/* ------------------------------------------------------------------ *
 * Fittings
 * ------------------------------------------------------------------ */

const TOP = 0.78;

/**
 * Shelf board height. Low enough that a 1.52 m eye still reads what is set on
 * it, high enough to walk under and to clear the head of anyone on the bench.
 */
const SHELF = 1.58;

/** Depth of the shelf board — a hat's worth, no more. */
const SHELF_DEPTH = 0.22;

/** Centre of the key board: dead on the eye line of someone standing at it. */
const RACK = 1.46;

/**
 * Console table: turned legs on a lower stretcher, an apron carrying one
 * drawer whose front stands proud of the carcass inside a cockbead, brass
 * knobs, and a top with a moulded lip under its overhang.
 */
function ConsoleTable({ width, immersive }: { width: number; immersive: boolean }) {
  const depth = 0.42;
  const apronFace = depth / 2 - 0.03;
  /* Drawer and its reveal are proportions of the carcass, not fixed boards. */
  const drawer = Math.min(0.68, width * 0.44);
  const legs: [number, number][] = [
    [-width / 2 + 0.09, -depth / 2 + 0.07],
    [width / 2 - 0.09, -depth / 2 + 0.07],
    [-width / 2 + 0.09, depth / 2 - 0.07],
    [width / 2 - 0.09, depth / 2 - 0.07],
  ];
  return (
    <group>
      {legs.map(([x, z]) => (
        <Cylinder
          key={`${x}:${z}`}
          position={[x, 0.3, z]}
          radiusTop={0.034}
          radiusBottom={0.019}
          height={0.6}
          segments={10}
          color={PALETTE.walnut}
          finish="polishedTimber"
        />
      ))}
      {/* Turned collars where the legs meet the apron, and again at the foot. */}
      {legs.map(([x, z]) => (
        <group key={`turn${x}:${z}`}>
          <Cylinder
            position={[x, 0.575, z]}
            radiusTop={0.045}
            height={0.035}
            segments={10}
            color={shade(PALETTE.walnut, 0.1)}
            finish="polishedTimber"
            castShadow={false}
          />
          <Cylinder
            position={[x, 0.02, z]}
            radiusTop={0.03}
            radiusBottom={0.033}
            height={0.04}
            segments={10}
            color={shade(PALETTE.walnut, -0.16)}
            finish="polishedTimber"
            castShadow={false}
          />
        </group>
      ))}
      {/* Lower stretcher shelf. */}
      <Box
        size={[width - 0.28, 0.022, depth - 0.2]}
        position={[0, 0.2, 0]}
        color={PALETTE.walnutDark}
        finish="timber"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[width - 0.18, 0.026, 0.026]}
          position={[0, 0.19, side * (depth / 2 - 0.07)]}
          color={PALETTE.walnutDark}
          finish="timber"
          castShadow={false}
        />
      ))}
      {/* Apron carcass. */}
      <Box
        size={[width - 0.1, 0.15, depth - 0.06]}
        position={[0, 0.665, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      {/* The reveal round the drawer, then the drawer front standing proud. */}
      <Box
        size={[drawer + 0.03, 0.155, 0.012]}
        position={[0, 0.665, apronFace + 0.004]}
        color={shade(PALETTE.walnut, -0.3)}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[drawer, 0.125, 0.024]}
        position={[0, 0.665, apronFace + 0.018]}
        color={shade(PALETTE.walnut, 0.14)}
        finish="polishedTimber"
      />
      {[-drawer * 0.32, drawer * 0.32].map((x) => (
        <group key={x}>
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[x, 0.665, apronFace + 0.033]}
            radiusTop={0.026}
            height={0.006}
            segments={10}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Sphere
            position={[x, 0.665, apronFace + 0.046]}
            radius={0.021}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
          />
        </group>
      ))}
      {immersive ? (
        <Box
          size={[0.014, 0.026, 0.01]}
          position={[0, 0.658, apronFace + 0.034]}
          color={PALETTE.ebony}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      {/* Top: moulded lip below an overhanging board. */}
      <Box
        size={[width + 0.02, 0.016, depth + 0.02]}
        position={[0, TOP - 0.046, 0]}
        color={shade(PALETTE.walnut, -0.18)}
        finish="polishedTimber"
        castShadow={false}
      />
      <SoftBox
        size={[width, 0.038, depth]}
        radius={0.008}
        position={[0, TOP - 0.019, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
    </group>
  );
}

/**
 * The day's post: envelopes with a folded flap and the sheet inside showing at
 * the edges, and the top one opened with its letter half drawn out.
 */
function Letters({
  seed,
  x,
  accent,
  immersive,
}: {
  seed: string;
  x: number;
  accent: string;
  immersive: boolean;
}) {
  const sheet = shade(PALETTE.linen, 0.09);
  return (
    <group position={[x, TOP, 0.02]}>
      {[0, 1, 2].map((index) => {
        const paper = index === 1 ? PALETTE.linen : shade(PALETTE.linen, -0.09);
        const lift = 0.0125 * index;
        return (
          <group
            key={index}
            position={[index * 0.013, lift, index * 0.012]}
            rotation={[0, seededRange(seed, 40 + index, -0.24, 0.24), 0]}
          >
            {/* Sheet edges, a hair wider than the envelope and paler. */}
            <Box
              size={[0.204, 0.004, 0.129]}
              position={[0, 0.002, 0]}
              color={sheet}
              finish="paintedTrim"
              castShadow={false}
            />
            <Box
              size={[0.198, 0.007, 0.124]}
              position={[0, 0.0075, 0]}
              color={paper}
              finish="paintedTrim"
              castShadow={false}
            />
            {/* Flap folded back across the top of the envelope. */}
            <Box
              size={[0.198, 0.003, 0.05]}
              position={[0, 0.0125, -0.036]}
              color={shade(paper, -0.09)}
              finish="paintedTrim"
              castShadow={false}
            />
            {index === 2 ? (
              <Box
                size={[0.038, 0.002, 0.028]}
                position={[0.07, 0.0125, 0.038]}
                color={shade(accent, 0.1)}
                finish="paintedTrim"
                castShadow={false}
              />
            ) : null}
          </group>
        );
      })}
      {immersive ? (
        <group position={[0.12, 0.045, 0.03]} rotation={[0, -0.42, 0]}>
          <Box size={[0.16, 0.003, 0.11]} color={sheet} finish="paintedTrim" castShadow={false} />
          <Box
            size={[0.11, 0.0012, 0.006]}
            position={[-0.01, 0.002, -0.024]}
            color={shade(PALETTE.ebony, 0.42)}
            finish="paintedTrim"
            castShadow={false}
          />
          <Box
            size={[0.13, 0.0012, 0.006]}
            position={[0, 0.002, 0.004]}
            color={shade(PALETTE.ebony, 0.42)}
            finish="paintedTrim"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}

/**
 * Mirror: a moulded frame with a gilt slip inside it, then the chamfered
 * border of the plate, then the silvered field standing proud of the bevel.
 */
function Mirror({ immersive }: { immersive: boolean }) {
  const width = 0.66;
  const height = 0.92;
  return (
    <group>
      <SoftBox
        size={[width, height, 0.05]}
        radius={0.024}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      {/* Inner moulding step of the frame. */}
      <SoftBox
        size={[width - 0.055, height - 0.055, 0.062]}
        radius={0.016}
        position={[0, 0, 0.008]}
        color={shade(PALETTE.walnut, 0.16)}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Gilt slip round the glass. */}
      <Box
        size={[width - 0.1, height - 0.1, 0.012]}
        position={[0, 0, 0.036]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* The bevel — a chamfered border a shade brighter than the field. */}
      <Box
        size={[width - 0.13, height - 0.13, 0.01]}
        position={[0, 0, 0.038]}
        color={shade(PALETTE.plasterCool, 0.14)}
        roughness={0.04}
        metalness={0.94}
        castShadow={false}
      />
      {/* Silvered field, sitting just proud of the bevel. */}
      <Box
        size={[width - 0.19, height - 0.19, 0.008]}
        position={[0, 0, 0.044]}
        color={PALETTE.plasterCool}
        roughness={0.03}
        metalness={0.98}
        castShadow={false}
      />
      {/* Crest over the frame. */}
      <SoftBox
        size={[0.26, 0.09, 0.05]}
        radius={0.028}
        position={[0, height / 2 + 0.03, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Sphere
        position={[0, height / 2 + 0.1, 0]}
        radius={0.033}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
      />
      {immersive
        ? [-1, 1].map((side) => (
            <Cylinder
              key={side}
              rotation={[0, 0, side * 0.42]}
              position={[side * 0.075, height / 2 + 0.16, -0.01]}
              radiusTop={0.004}
              height={0.19}
              segments={6}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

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

function CoatRail({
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

function UmbrellaStand({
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

function Boots({ seed }: { seed: string }) {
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
function HallBench({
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

function WallClock({ detail, immersive }: { detail: 'low' | 'high'; immersive: boolean }) {
  return (
    <group>
      {/* Case, with a moulded edge standing proud behind the bezel. */}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.2}
        height={0.07}
        segments={16}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, -0.024]}
        radiusTop={0.212}
        height={0.022}
        segments={16}
        color={shade(PALETTE.walnut, -0.2)}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Brass bezel ring. */}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.042]}
        radiusTop={0.19}
        height={0.024}
        segments={16}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Dial, with the chapter ring left proud of the sunk centre. */}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.05]}
        radiusTop={0.163}
        height={0.012}
        segments={16}
        color={PALETTE.linen}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.052]}
        radiusTop={0.142}
        height={0.008}
        segments={16}
        color={shade(PALETTE.linen, -0.07)}
        finish="ceramic"
        castShadow={false}
      />
      <Box
        size={[0.016, 0.115, 0.008]}
        position={[0.018, 0.03, 0.06]}
        rotation={[0, 0, -0.55]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      <Box
        size={[0.013, 0.075, 0.008]}
        position={[-0.026, -0.012, 0.06]}
        rotation={[0, 0, 1.15]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      {immersive ? (
        <Box
          size={[0.006, 0.15, 0.005]}
          position={[-0.03, 0.02, 0.064]}
          rotation={[0, 0, 0.4]}
          color={PALETTE.brick}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      <Sphere
        position={[0, 0, 0.066]}
        radius={0.016}
        segments={8}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high'
        ? Array.from({ length: 12 }, (_, index) => {
            const angle = (index / 12) * Math.PI * 2;
            return (
              <Box
                key={index}
                size={[0.011, index % 3 === 0 ? 0.028 : 0.018, 0.006]}
                position={[Math.sin(angle) * 0.152, Math.cos(angle) * 0.152, 0.057]}
                rotation={[0, 0, -angle]}
                color={PALETTE.ebony}
                finish="iron"
                castShadow={false}
              />
            );
          })
        : null}
      {immersive
        ? [-0.055, 0.055].map((x) => (
            <Cylinder
              key={x}
              rotation={[Math.PI / 2, 0, 0]}
              position={[x, -0.055, 0.058]}
              radiusTop={0.008}
              height={0.004}
              segments={8}
              color={shade(PALETTE.linen, -0.4)}
              finish="ceramic"
              castShadow={false}
            />
          ))
        : null}
      {/* Glass over the dial. */}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.062]}
        radiusTop={0.17}
        height={0.006}
        segments={16}
        color={PALETTE.glassCool}
        finish="glass"
        opacity={0.16}
        depthWrite={false}
        castShadow={false}
      />
    </group>
  );
}

/**
 * Hall shelf: a moulded board on two shaped brackets.
 *
 * The wall the bench stands against carried nothing above knee height, and a
 * walker turning round is looking straight at that elevation. A shelf is what a
 * hall actually puts there — the ledge things land on when your hands are full.
 */
function HallShelf({ width, detail }: { width: number; detail: 'low' | 'high' }) {
  const bracketX = width / 2 - 0.1;
  return (
    <group>
      <Box
        size={[width, 0.03, SHELF_DEPTH]}
        position={[0, 0, SHELF_DEPTH / 2 - 0.02]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      {/* A nosing under the front edge. From below — which is how anyone in the
          room sees this board — the underside is most of what reads. */}
      <Box
        size={[width, 0.022, 0.034]}
        position={[0, -0.024, SHELF_DEPTH - 0.038]}
        color={shade(PALETTE.walnut, -0.18)}
        finish="polishedTimber"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <group key={side} position={[side * bracketX, 0, 0]}>
          {/* Diagonal brace, running from the wall foot up to the board front. */}
          <Box
            size={[0.028, 0.235, 0.03]}
            position={[0, -0.115, 0.085]}
            rotation={[0.7, 0, 0]}
            color={shade(PALETTE.walnut, -0.08)}
            finish="timber"
            castShadow={false}
          />
          {detail === 'high' ? (
            <Box
              size={[0.028, 0.19, 0.034]}
              position={[0, -0.113, 0.002]}
              color={PALETTE.walnut}
              finish="timber"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
    </group>
  );
}

/**
 * The porch lantern, kept on the shelf: a six-sided glazed drum between brass
 * rings under a domed cap, with a candle burning in it. The flame is emissive
 * and nothing more.
 *
 * That used to be stated here as doctrine — "the room takes its light from the
 * shell, never from props" — and it had stopped being true: nine of the twelve
 * kits mount a `<pointLight>` inside a fixture. The real constraint is narrower
 * and is written up on `KitLight` in `kitTypes.ts`: a light count that changes
 * as the camera moves re-resolves every shader program in the scene, so a NEW
 * fixture declares its emitter as data instead of mounting one.
 */
function Lantern({ detail, immersive }: { detail: 'low' | 'high'; immersive: boolean }) {
  return (
    <group>
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.012, 0]}
          radiusTop={0.062}
          radiusBottom={0.068}
          height={0.024}
          segments={8}
          color={PALETTE.brassDark}
          finish="brass"
        />
      ) : null}
      <Cylinder
        position={[0, 0.036, 0]}
        radiusTop={0.056}
        radiusBottom={0.059}
        height={0.03}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Six-sided, because a lantern is panes in a frame rather than a tube. */}
      <Cylinder
        position={[0, 0.131, 0]}
        radiusTop={0.052}
        height={0.16}
        segments={6}
        color={PALETTE.glassCool}
        finish="glass"
        opacity={0.26}
        depthWrite={false}
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.086, 0]}
        radiusTop={0.012}
        radiusBottom={0.014}
        height={0.08}
        segments={8}
        color={shade(PALETTE.linen, -0.06)}
        finish="ceramic"
        castShadow={false}
      />
      <Sphere
        position={[0, 0.14, 0]}
        radius={0.017}
        segments={8}
        scale={[0.72, 1.5, 0.72]}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={2.1}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.216, 0]}
          radiusTop={0.058}
          radiusBottom={0.055}
          height={0.014}
          segments={8}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Cylinder
        position={[0, 0.247, 0]}
        radiusTop={0.018}
        radiusBottom={0.056}
        height={0.05}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
      />
      {immersive ? (
        <Sphere
          position={[0, 0.283, 0]}
          radius={0.015}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** A felt hat set down crown-up: brim, tapered crown, ribbon band proud of it. */
function Hat({ seed, tone }: { seed: string; tone: string }) {
  return (
    <group rotation={[0, seededRange(seed, 170, -0.6, 0.6), 0]}>
      <Cylinder
        position={[0, 0.009, 0]}
        radiusTop={0.107}
        radiusBottom={0.103}
        height={0.018}
        segments={12}
        color={tone}
        finish="fabric"
      />
      <Cylinder
        position={[0, 0.066, 0]}
        radiusTop={0.069}
        radiusBottom={0.082}
        height={0.096}
        segments={12}
        color={tone}
        finish="fabric"
      />
      <Cylinder
        position={[0, 0.034, 0]}
        radiusTop={0.084}
        radiusBottom={0.087}
        height={0.026}
        segments={12}
        color={shade(tone, -0.3)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/**
 * A pair of gloves left on the shelf. The second one hangs over the nosing, so
 * it breaks the board's edge and falls to the walker's own eye line.
 */
function Gloves({ seed }: { seed: string }) {
  return (
    <group>
      <SoftBox
        size={[0.075, 0.026, 0.12]}
        radius={0.012}
        position={[0, 0.028, SHELF_DEPTH * 0.44]}
        rotation={[0, seededRange(seed, 172, -0.5, 0.5), 0]}
        color={shade(PALETTE.leather, -0.1)}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[0.07, 0.13, 0.03]}
        radius={0.013}
        position={[0.085, -0.045, SHELF_DEPTH - 0.032]}
        rotation={[0.22, seededRange(seed, 173, -0.2, 0.2), 0.07]}
        color={PALETTE.leather}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/**
 * Letter rack and key hooks — the board by the door holding the things you
 * cannot leave without. A backboard under a moulded cap, hooks in a row across
 * the top with keys off them, and a slatted pocket at the foot with cards
 * standing in it. It hangs at eye height on purpose: the clock is above head
 * height and the umbrella stand is at the ankle, and between them the wall used
 * to be a metre of blank plaster.
 */
function LetterRack({
  seed,
  accent,
  detail,
  immersive,
}: {
  seed: string;
  accent: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const width = 0.36;
  const height = 0.3;
  const hooks = detail === 'high' ? 3 : 2;
  const span = width - 0.13;
  const hookY = height / 2 - 0.058;
  const pocketFoot = -height / 2 + 0.012;
  return (
    <group>
      <Box size={[width, height, 0.016]} color={PALETTE.walnut} finish="polishedTimber" />
      {/* Cap standing proud on all three exposed faces, so the board has a top. */}
      <Box
        size={[width + 0.032, 0.026, 0.052]}
        position={[0, height / 2 + 0.009, 0.016]}
        color={shade(PALETTE.walnut, 0.12)}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Pocket: one slat across the foot, and a lip so the cards cannot slide. */}
      <Box
        size={[width - 0.032, 0.1, 0.014]}
        position={[0, pocketFoot + 0.05, 0.046]}
        color={shade(PALETTE.walnut, 0.08)}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <Box
          size={[width - 0.032, 0.016, 0.03]}
          position={[0, pocketFoot + 0.104, 0.052]}
          color={shade(PALETTE.walnut, -0.2)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}
      {Array.from({ length: hooks }, (_, index) => {
        const x = -span / 2 + (span / (hooks - 1)) * index;
        return (
          <group key={index} position={[x, hookY, 0]}>
            <Cylinder
              rotation={[Math.PI / 2, 0, 0]}
              position={[0, 0, 0.021]}
              radiusTop={0.006}
              radiusBottom={0.008}
              height={0.034}
              segments={6}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            {immersive && index < 2 ? (
              <group position={[0, 0, 0.03]}>
                {/* Ward end down, bow over the hook: a key hangs the way it hangs. */}
                <Cylinder
                  position={[0, -0.052, 0]}
                  radiusTop={0.0035}
                  height={0.072}
                  segments={6}
                  color={PALETTE.brassDark}
                  finish="brass"
                  castShadow={false}
                />
                <Cylinder
                  rotation={[Math.PI / 2, 0, 0]}
                  position={[0, -0.02, 0]}
                  radiusTop={0.013}
                  height={0.004}
                  segments={8}
                  color={PALETTE.brass}
                  finish="brass"
                  castShadow={false}
                />
              </group>
            ) : null}
          </group>
        );
      })}
      {detail === 'high' ? (
        <>
          <Box
            size={[0.1, 0.092, 0.005]}
            position={[-0.055, pocketFoot + 0.116, 0.03]}
            rotation={[0.13, seededRange(seed, 174, -0.12, 0.12), 0.04]}
            color={PALETTE.linen}
            finish="paintedTrim"
            castShadow={false}
          />
          <Box
            size={[0.088, 0.074, 0.005]}
            position={[0.048, pocketFoot + 0.106, 0.026]}
            rotation={[0.11, seededRange(seed, 175, -0.14, 0.14), -0.05]}
            color={shade(accent, 0.34)}
            finish="paintedTrim"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * The hall lantern, hung on its chain.
 *
 * The hall was the emptiest room in the house above waist height — 32 of its
 * 248 meshes over 1.7 m, and 218 of them within touching distance of a wall.
 * From the doorway it read as a corridor of joinery with a hole in the middle,
 * because nothing crossed the space the eye travels through.
 *
 * A lantern is the right answer rather than merely a convenient one: it is what
 * hangs in a hall, it is legible from every angle, and eight meshes buy an
 * occluder at the exact height and depth the room was missing. It carries the
 * same six-sided drum as the porch lantern on the shelf, at twice the size, so
 * the two read as a pair rather than as two unrelated brass objects.
 */
function HangingLantern({
  mount,
  detail,
  immersive,
}: {
  mount: { ceiling: number; drop: number; y: number };
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const head = mount.y;
  return (
    <group>
      <Cylinder
        position={[0, mount.ceiling - 0.018, 0]}
        radiusTop={0.075}
        radiusBottom={0.058}
        height={0.036}
        segments={12}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {/* One rod reading as a chain, with a link at each end: three dozen real
          links would be three dozen draw calls for a line 8 mm wide. */}
      <Cylinder
        position={[0, head + mount.drop / 2, 0]}
        radiusTop={0.008}
        height={mount.drop}
        segments={6}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, head + 0.012, 0]}
        radiusTop={0.026}
        radiusBottom={0.03}
        height={0.024}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Domed cap, then the glazed drum, then the base ring — read top down,
          which is how a hung lantern is actually seen. */}
      <Cylinder
        position={[0, head - 0.052, 0]}
        radiusTop={0.036}
        radiusBottom={0.112}
        height={0.1}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
      />
      <Cylinder
        position={[0, head - 0.112, 0]}
        radiusTop={0.116}
        radiusBottom={0.11}
        height={0.026}
        segments={8}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, head - 0.28, 0]}
        radiusTop={0.104}
        segments={6}
        height={0.31}
        color={PALETTE.glassCool}
        finish="glass"
        opacity={0.24}
        depthWrite={false}
        castShadow={false}
      />
      <Cylinder
        position={[0, head - 0.448, 0]}
        radiusTop={0.11}
        radiusBottom={0.116}
        height={0.028}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
      />
      {/* The candle, and the flame that makes the whole thing read as lit. */}
      <Cylinder
        position={[0, head - 0.36, 0]}
        radiusTop={0.021}
        radiusBottom={0.024}
        height={0.15}
        segments={8}
        color={shade(PALETTE.linen, -0.05)}
        finish="ceramic"
        castShadow={false}
      />
      <Sphere
        position={[0, head - 0.264, 0]}
        radius={0.03}
        segments={10}
        scale={[0.72, 1.5, 0.72]}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={2.3}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high'
        ? /* Corner posts between the rings: what turns a glass tube into a frame
           of panes, and the one part that survives being seen in silhouette. */
          [0, 1, 2].map((index) => {
            const angle = (index * Math.PI * 2) / 3;
            return (
              <Box
                key={index}
                size={[0.014, 0.32, 0.014]}
                position={[Math.cos(angle) * 0.098, head - 0.28, Math.sin(angle) * 0.098]}
                rotation={[0, -angle, 0]}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
            );
          })
        : null}
      {immersive ? (
        <Sphere
          position={[0, head - 0.472, 0]}
          radius={0.022}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ */

const surfaces: RoomSurfaces = {
  floor: 'stone',
  wall: PALETTE.plaster,
  wainscot: PALETTE.walnut,
  ceiling: PALETTE.trim,
  grain: 'z',
};

const Kit: RoomKit = ({ room, locus, detail, immersive }) => {
  const seed = room.locusId;
  const accent = locus.color;
  const high = detail === 'high';
  const walls = orderedWalls(room);
  const [main, second, third] = walls;
  if (!main || !second || !third) return null;
  /* Only there when the room has no cut-away side. Otherwise the fourth wall is
     the one the doorway camera looks in through, and it stays bare. */
  const fourth: Wall | undefined = walls[3];

  // A mirror needs clear wall at eye height; under a window the console still
  // fits, so the glass moves to the next wall instead of sitting on the sash.
  const mirrorOverConsole = blockedHalf(main, 2.1) < 0.02;
  // The console is sized to its wall — it used to be a fixed 1.18m carcass no
  // matter how much wall it had, so a 3.7m wall read as one small table adrift.
  const table = fitOn(main, mirrorOverConsole ? 2.1 : 0.85, -1, Math.min(1.66, main.half * 0.9));
  const consoleWidth = Math.max(0.9, table.width);
  const spare = fitOn(second, 2.1, -1, 0.7);
  const coatRun = fitOn(
    second,
    1.9,
    mirrorOverConsole ? -1 : 1,
    Math.min(1.72, second.half * 0.86),
  );
  // On a wall with no opening both fits land on centre, so hand-separate them
  // along the wall's own length rather than at a fixed 0.64m.
  const shared = !mirrorOverConsole && Math.abs(spare.x) < 0.02;
  const mirrorX = mirrorOverConsole ? table.x : shared ? -second.half * 0.4 : spare.x;
  const coats = { x: shared ? second.half * 0.4 : coatRun.x, width: coatRun.width };
  const clock = fitOn(third, 2.1, 1, 0.42);
  const clockClear = blockedHalf(third, 0.6) < 0.02;
  const clockX = clockClear ? third.half * 0.46 : clock.x;
  const standX = clockClear ? -third.half * 0.52 : -clock.x;
  // The fourth wall carried nothing at all; at this size that is a whole bare
  // elevation, so the bench that a hall always has goes on it — when the room
  // has a fourth wall to give it.
  const noRun = { x: 0, width: 0 };
  const bench = fourth ? fitOn(fourth, 0.5, -1, Math.min(1.4, fourth.half * 0.76)) : noRun;
  const benchFits = bench.width > 0.82;
  // The bench alone leaves that elevation blank from the seat upwards, and on a
  // wall too short for a bench it stays blank altogether. The shelf takes its
  // own fit: the bench's was measured at seat height, and a window that clears
  // a bench will still cut a shelf. It only borrows the bench's centre when
  // nothing pierces the wall up there.
  const shelfRun = fourth
    ? fitOn(fourth, SHELF + 0.2, -1, Math.min(1.04, fourth.half * 0.62))
    : noRun;
  const shelfWidth = benchFits
    ? Math.min(shelfRun.width, Math.max(0.62, bench.width * 0.78))
    : shelfRun.width;
  const shelfFits = shelfWidth > 0.52;
  const shelfX = fourth
    ? clampX(
        fourth,
        benchFits && blockedHalf(fourth, SHELF + 0.2) < 0.02 ? bench.x : shelfRun.x,
        shelfWidth / 2,
      )
    : 0;
  // The key board hangs over the umbrella stand — one corner for the things you
  // put down on the way in — unless the wall is pierced at eye height, in which
  // case it takes the clear run on the stand's side instead.
  const rackRun = fitOn(third, RACK, -1, 0.4);
  const rackX = clampX(third, blockedHalf(third, RACK) < 0.02 ? standX : rackRun.x, 0.21);
  const runnerAlongZ = room.size.depth >= room.size.width;
  /* Hung well clear of the plaster: every wall in this room carries something
     at head height — mirror, clock, coat rail, key board — and a lantern
     grazing any of them stops reading as hung. */
  const lantern = overhead(room, seed, 11, { standoff: 0.62, headroom: 1.9, maxDrop: 0.52 });

  return (
    <group>
      <group position={[lantern.x, 0, lantern.z]}>
        <HangingLantern mount={lantern} detail={detail} immersive={immersive} />
      </group>

      <Rug
        width={runnerAlongZ ? Math.min(1.22, room.size.width * 0.3) : room.size.width - 1.0}
        depth={runnerAlongZ ? room.size.depth - 1.0 : Math.min(1.22, room.size.depth * 0.3)}
        color={accent}
        field={shade(accent, -0.58)}
        position={[0, 0.016, 0]}
      />

      <group rotation={[0, main.yaw, 0]}>
        <group position={[table.x, 0, -main.back + 0.26]}>
          <ConsoleTable width={consoleWidth} immersive={immersive} />
          {high ? (
            <Letters seed={seed} x={consoleWidth * 0.22} accent={accent} immersive={immersive} />
          ) : null}
          {high ? (
            <>
              <Cylinder
                position={[-consoleWidth * 0.3, TOP + 0.09, 0]}
                radiusTop={0.07}
                radiusBottom={0.05}
                height={0.18}
                segments={12}
                color={PALETTE.glassCool}
                finish="glass"
                opacity={0.55}
                depthWrite={false}
                castShadow={false}
              />
              <Cylinder
                position={[-consoleWidth * 0.3, TOP + 0.175, 0]}
                radiusTop={0.072}
                radiusBottom={0.07}
                height={0.012}
                segments={12}
                color={shade(PALETTE.glassCool, -0.22)}
                finish="glass"
                opacity={0.7}
                depthWrite={false}
                castShadow={false}
              />
              <Sphere
                position={[-consoleWidth * 0.3, TOP + 0.24, 0]}
                radius={0.06}
                segments={10}
                color={PALETTE.foliage}
                finish="fabric"
              />
              <Sphere
                position={[-consoleWidth * 0.3 + 0.06, TOP + 0.19, 0.03]}
                radius={0.045}
                segments={10}
                color={PALETTE.foliageDeep}
                finish="fabric"
              />
            </>
          ) : null}
        </group>
        {mirrorOverConsole ? (
          <group position={[mirrorX, 1.58, -main.back + 0.05]}>
            <Mirror immersive={immersive} />
          </group>
        ) : null}
      </group>

      <group rotation={[0, second.yaw, 0]}>
        {mirrorOverConsole ? null : (
          <group position={[mirrorX, 1.5, -second.back + 0.05]}>
            <Mirror immersive={immersive} />
          </group>
        )}
        <group position={[coats.x, 0, -second.back + 0.05]}>
          <CoatRail
            width={coats.width}
            accent={accent}
            seed={seed}
            detail={detail}
            immersive={immersive}
          />
          {high ? (
            <group position={[coats.width * 0.24, 0, 0.24]}>
              <Boots seed={seed} />
            </group>
          ) : null}
        </group>
      </group>

      <group rotation={[0, third.yaw, 0]}>
        <group position={[clockX, 1.86, -third.back + 0.06]}>
          <WallClock detail={detail} immersive={immersive} />
        </group>
        <group position={[standX, 0, -third.back + 0.22]}>
          <UmbrellaStand seed={seed} detail={detail} immersive={immersive} />
        </group>
        <group position={[rackX, RACK, -third.back + 0.05]}>
          <LetterRack seed={seed} accent={accent} detail={detail} immersive={immersive} />
        </group>
      </group>

      {fourth ? (
        <group rotation={[0, fourth.yaw, 0]}>
          {benchFits ? (
            <group position={[bench.x, 0, -fourth.back + 0.23]}>
              <HallBench
                width={bench.width}
                accent={shade(accent, -0.2)}
                seed={seed}
                detail={detail}
                immersive={immersive}
              />
            </group>
          ) : null}
          {shelfFits ? (
            <group position={[shelfX, SHELF, -fourth.back + 0.04]}>
              <HallShelf width={shelfWidth} detail={detail} />
              <group
                position={[-shelfWidth * 0.29, 0.015, SHELF_DEPTH * 0.46]}
                rotation={[0, seededRange(seed, 176, -0.5, 0.5), 0]}
              >
                <Lantern detail={detail} immersive={immersive} />
              </group>
              {high ? (
                <>
                  <group position={[shelfWidth * 0.27, 0.015, SHELF_DEPTH * 0.46]}>
                    <Hat
                      seed={seed}
                      tone={seededPick(seed, 168, [PALETTE.wool, PALETTE.walnutDark, PALETTE.iron])}
                    />
                  </group>
                  <Gloves seed={seed} />
                </>
              ) : null}
            </group>
          ) : null}
        </group>
      ) : null}
    </group>
  );
};

/** The candle in the hall lantern. See `KitLight`. */
const lights = (room: RoomPlacement): KitLight[] => {
  const lantern = overhead(room, room.locusId, 11, {
    standoff: 0.62,
    headroom: 1.9,
    maxDrop: 0.52,
  });
  return [
    {
      position: [lantern.x, lantern.y - 0.264, lantern.z],
      color: PALETTE.lampWarm,
      intensity: 1.3,
      distance: 3.8,
    },
  ];
};

const kit: RoomKitModule = { surfaces, Kit, lights };

export default kit;
