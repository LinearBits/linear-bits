/**
 * Hash Market — Dex Spellman and the hash map.
 *
 * Six shuttered stalls stand in a horseshoe around one spot, and Dex never
 * leaves it. He names a key (it hovers off his wand tip in the stall's own
 * colour), the wand flicks, a bolt goes straight to that stall and its shutter
 * rolls up with the lamp lit — while the other five stay shut. Nobody walks
 * the rows: the key is the address. The last beat is the complement: one key
 * named, two stalls answer, and a ribbon arches between them over his head.
 */

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '../../shared/materials';
import { Box, Cylinder, Sphere, type Vec3 } from '../../shared/primitives';
import type { AnchorProps } from '../../shared/types';
import { Dex } from '../cast/citizens';
import { CAST_HEIGHT } from '../cast/types';
import { SKELETON, poseCharacter, useCharacterRig } from '../../shared/character';
import { useActiveFrame } from '../../shared/useActiveFrame';
import {
  CHEST_FOLLOW,
  CityStage,
  GlowBox,
  HAND_DROP,
  SHOULDER_HALF,
  STAGE_TOP,
  Strut,
  mix,
  reachFor,
  rotY,
  toFigureSpace,
} from '../shared';

const DEG = Math.PI / 180;

/* ------------------------------------------------------------------ *
 * The market
 * ------------------------------------------------------------------ */

/** Six keys, six colours. A stall's awning, glyph block and the token Dex names all wear its key. */
const KEY_COLORS: readonly string[] = [
  '#ff6b6b',
  '#ffd166',
  '#9bf07a',
  '#5eead4',
  '#63b3ff',
  '#ff8fb1',
];
const STALL_COUNT = KEY_COLORS.length;
const STALL_INDICES = KEY_COLORS.map((_, index) => index);

/** Horseshoe: azimuths clockwise from north (−z), so stall 0 is west-south-west and stall 5 east-south-east. */
const STALL_AZ: readonly number[] = [-105, -63, -21, 21, 63, 105].map((degrees) => degrees * DEG);
const STALL_R = 0.46;

/** How far the shutter rolls up. Never all the way: a zero scale is a zero determinant, which the museum reads as a mirrored mesh. */
const SHUTTER_ROLL = 0.92;

/** Where the calls land, in stall space (origin on the stall's floor, +z toward the market centre). */
const SHUTTER_LOCAL: Vec3 = [0, 0.36, 0.07];
const GLYPH_LOCAL: Vec3 = [0, 0.643, 0.044];

/** Stall space → stage space. A stall group is rotated by −azimuth so its front faces the centre. */
function stallPoint(index: number, [x, y, z]: Vec3): Vec3 {
  const a = STALL_AZ[index]!;
  return [
    STALL_R * Math.sin(a) + x * Math.cos(a) - z * Math.sin(a),
    STAGE_TOP + y,
    -STALL_R * Math.cos(a) + x * Math.sin(a) + z * Math.cos(a),
  ];
}

const SHUTTER_AT: readonly Vec3[] = STALL_INDICES.map((index) => stallPoint(index, SHUTTER_LOCAL));
const GLYPH_AT: readonly Vec3[] = STALL_INDICES.map((index) => stallPoint(index, GLYPH_LOCAL));
const RIBBON_APEX: Vec3 = [0, 0.98, -0.02];

/* ------------------------------------------------------------------ *
 * The calls
 *
 * Four single keys, then the complement pair. Every stall is named exactly
 * once per cycle, and the pair is the west and east stalls of the middle
 * row so the ribbon between them clears the awnings.
 * ------------------------------------------------------------------ */

type Beat = Readonly<{
  keys: readonly number[];
  start: number;
  length: number;
  yaw: number;
  turn: number;
}>;

/** `keys[0]` is always the key Dex names; a second entry is the complement the market answers with. */
const CALLS: ReadonlyArray<readonly number[]> = [[3], [0], [5], [2], [1, 4]];
const SINGLE_BEAT = 1.15;
const PAIR_BEAT = 1.9;

/** The figure faces +z at yaw 0, so facing a stall at azimuth `a` (measured from −z) is yaw π − a. */
const BEATS: readonly Beat[] = (() => {
  const yaws = CALLS.map(
    (keys) => Math.PI - keys.reduce((sum, key) => sum + STALL_AZ[key]!, 0) / keys.length,
  );
  let start = 0;
  return CALLS.map((keys, index) => {
    const length = keys.length > 1 ? PAIR_BEAT : SINGLE_BEAT;
    // Wrapped, so the pivot from the west end to the east end goes the short way round through the open side.
    const delta = yaws[index]! - yaws[(index + CALLS.length - 1) % CALLS.length]!;
    const beat = {
      keys,
      start,
      length,
      yaw: yaws[index]!,
      turn: Math.atan2(Math.sin(delta), Math.cos(delta)),
    };
    start += length;
    return beat;
  });
})();
const CYCLE = BEATS.reduce((sum, beat) => sum + beat.length, 0);
const PAIR = BEATS[BEATS.length - 1]!.keys;

/** Idle freezes the first beat mid-name: turned to the stall, wand up, key hovering, nothing open yet. */
const IDLE_TIME = BEATS[0]!.start + BEATS[0]!.length * 0.12;

/* ------------------------------------------------------------------ *
 * Dex
 * ------------------------------------------------------------------ */

const DEX_AT: Vec3 = [0, STAGE_TOP, 0.06];
const DEX_SCALE = 0.95;
/** Body space (the rig's 0.95 m) → stage metres at Dex's canon height. */
const DEX_BODY = (CAST_HEIGHT['dex-spellman']! / 0.95) * DEX_SCALE;
/** Wand tip, measured from the wrist: the rig's hand drop, the hold, the wand and its tip. */
const WAND_LENGTH = 0.2;
const WAND_TIP_DROP = HAND_DROP + 0.02 + WAND_LENGTH + 0.01;
/** Shoulder → wand tip along a straight arm, body units. */
const WAND_REACH = SKELETON.shoulder - SKELETON.wrist + WAND_TIP_DROP;

/** Where the wand hand goes to name a key (chest space): high, forward, a little out. */
const NAME_UP: Vec3 = [0.22, 1.0, 0.2];
const LEFT_REST: Vec3 = [-0.2, 0.26, 0.14];

const UP = new THREE.Vector3(0, 1, 0);
const scratch = {
  from: new THREE.Vector3(),
  to: new THREE.Vector3(),
  dir: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
};

/* ------------------------------------------------------------------ *
 * Props
 * ------------------------------------------------------------------ */

type StallProps = {
  index: number;
  color: string;
  active: boolean;
  fine: boolean;
  shutter: (node: THREE.Group | null) => void;
  lamp: (node: THREE.Group | null) => void;
};

/**
 * One stall: posts and a counter, a back wall, a roller shutter under its
 * drum, a striped awning with the key glyph riding on top. The lamp and the
 * wash of light on the back wall live in a group the anchor shows only while
 * the shutter is up — materials are shared through the cache, so a lamp is
 * switched on by visibility, never by dimming its emissive.
 */
function Stall({ index, color, active, fine, shutter, lamp }: StallProps) {
  const key = KEY_COLORS[index]!;
  const a = STALL_AZ[index]!;
  const cream = '#f1e7ce';
  return (
    <group
      position={[STALL_R * Math.sin(a), STAGE_TOP, -STALL_R * Math.cos(a)]}
      rotation={[0, -a, 0]}
    >
      {([-1, 1] as const).map((side) => (
        <Cylinder
          key={side}
          position={[side * 0.105, 0.3, 0.06]}
          radiusTop={0.011}
          radiusBottom={0.013}
          height={0.6}
          segments={8}
          color={PALETTE.walnut}
          finish="timber"
        />
      ))}
      <Box
        size={[0.22, 0.16, 0.13]}
        position={[0, 0.08, 0.005]}
        color={PALETTE.oak}
        finish="timber"
      />
      {fine ? (
        <Box
          size={[0.24, 0.02, 0.15]}
          position={[0, 0.17, 0.005]}
          color={PALETTE.oakLight}
          finish="polishedTimber"
        />
      ) : null}
      <Box
        size={[0.22, 0.36, 0.016]}
        position={[0, 0.36, -0.058]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      <group ref={lamp} visible={false}>
        <Box
          size={[0.2, 0.3, 0.006]}
          position={[0, 0.36, -0.048]}
          color={color}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={0.9}
          castShadow={false}
        />
        <Sphere
          position={[0, 0.47, 0]}
          radius={0.028}
          segments={10}
          color={PALETTE.lampCore}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={1.6}
          castShadow={false}
        />
      </group>
      {fine ? (
        <Cylinder
          position={[0, 0.516, 0]}
          radiusTop={0.004}
          height={0.036}
          segments={6}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      <Cylinder
        position={[0, 0.535, 0.066]}
        rotation={[0, 0, Math.PI / 2]}
        radiusTop={0.022}
        height={0.22}
        segments={10}
        color={PALETTE.iron}
        finish="iron"
      />
      <group ref={shutter} position={[0, 0.52, 0.067]}>
        <Box
          size={[0.19, 0.32, 0.01]}
          position={[0, -0.16, 0]}
          color={PALETTE.steel}
          finish="iron"
        />
        <Box
          size={[0.2, 0.022, 0.018]}
          position={[0, -0.315, 0]}
          color={shade(PALETTE.iron, 0.1)}
          finish="iron"
        />
      </group>
      <group position={[0, 0.6, 0.06]} rotation={[0.35, 0, 0]}>
        <Box size={[0.28, 0.014, 0.18]} color={shade(key, -0.25)} finish="fabric" />
        {fine
          ? [-0.07, 0.07].map((x) => (
              <Box
                key={x}
                size={[0.045, 0.006, 0.18]}
                position={[x, 0.009, 0]}
                color={cream}
                finish="fabric"
                castShadow={false}
              />
            ))
          : null}
        {fine ? (
          <Box
            size={[0.28, 0.03, 0.008]}
            position={[0, -0.012, 0.09]}
            color={cream}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
        <GlowBox
          size={[0.05, 0.05, 0.05]}
          radius={0.01}
          position={[0, 0.036, -0.03]}
          color={key}
          active={active}
        />
      </group>
    </group>
  );
}

/** The wand in Dex's hand, tip pointing on past the fingers, with the six key tokens stacked at the tip — one shown at a time. */
function Wand({
  active,
  tokens,
}: {
  active: boolean;
  tokens: ReadonlyArray<(node: THREE.Group | null) => void>;
}) {
  return (
    <group position={[0, -0.02, 0]}>
      <Cylinder
        position={[0, -WAND_LENGTH / 2, 0]}
        radiusTop={0.005}
        radiusBottom={0.008}
        height={WAND_LENGTH}
        segments={8}
        color="#2a1c14"
        finish="polishedTimber"
      />
      <Sphere
        position={[0, -WAND_LENGTH - 0.01, 0]}
        radius={0.012}
        segments={8}
        color="#efe2b8"
        finish="ceramic"
      />
      {STALL_INDICES.map((index) => (
        <group key={index} ref={tokens[index]!} visible={false}>
          <GlowBox
            size={[0.034, 0.034, 0.034]}
            radius={0.008}
            position={[0, -WAND_LENGTH - 0.055, 0]}
            rotation={[0.6, 0.5, 0]}
            color={KEY_COLORS[index]!}
            active={active}
          />
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * The anchor
 * ------------------------------------------------------------------ */

export function HashMarketAnchor({ color, active, detail }: AnchorProps) {
  const fine = detail === 'high';
  const rig = useCharacterRig();
  const pivot = useRef<THREE.Group>(null);
  const bolt = useRef<THREE.Group>(null);
  const ribbon = useRef<THREE.Group>(null);
  const shutters = useRef<Array<THREE.Group | null>>([]);
  const lamps = useRef<Array<THREE.Group | null>>([]);
  const tokens = useRef<Array<THREE.Group | null>>([]);
  // Stable callbacks, or every render detaches and re-attaches eighteen groups.
  const slots = useMemo(
    () => ({
      shutter: STALL_INDICES.map((index) => (node: THREE.Group | null) => {
        shutters.current[index] = node;
      }),
      lamp: STALL_INDICES.map((index) => (node: THREE.Group | null) => {
        lamps.current[index] = node;
      }),
      token: STALL_INDICES.map((index) => (node: THREE.Group | null) => {
        tokens.current[index] = node;
      }),
    }),
    [],
  );

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.getElapsedTime() : IDLE_TIME;
    const smooth = THREE.MathUtils.smoothstep;
    const phase = time % CYCLE;
    let index = 0;
    for (let candidate = 1; candidate < BEATS.length; candidate += 1) {
      if (phase >= BEATS[candidate]!.start) index = candidate;
    }
    const step = BEATS[index]!;
    const u = (phase - step.start) / step.length;
    const own = step.keys[0]!;
    const partner: number | undefined = step.keys[1]!;

    // One beat: turn to the stall, name the key, flick, the bolt lands, the
    // shutter snaps up, hold, it rolls down, the wand comes back up for the next name.
    const turned = active ? smooth(u, 0, 0.22) : 1;
    const yaw = step.yaw - step.turn * (1 - turned);
    const flick = smooth(u, 0.2, 0.3) - smooth(u, 0.82, 0.95);
    const open = smooth(u, 0.34, 0.41) - smooth(u, 0.78, 0.9);
    const named = u >= 0.04 && u < 0.9;
    const hop = smooth(u, 0.29, 0.34) * (1 - smooth(u, 0.38, 0.5)) * 0.02;
    // A pivot is a step, not a turntable: the outside foot comes up and round while the inside foot stays planted.
    const stepLift = Math.sin(Math.PI * turned) * Math.min(1, Math.abs(step.turn) / 1.2);

    if (pivot.current) pivot.current.rotation.y = yaw;
    for (let stall = 0; stall < STALL_COUNT; stall += 1) {
      // Exactly the named stall(s) move. A scan would be every shutter twitching; none does.
      const opening = step.keys.includes(stall) ? open : 0;
      const shutter = shutters.current[stall]!;
      if (shutter) shutter.scale.y = 1 - opening * SHUTTER_ROLL;
      const lamp = lamps.current[stall]!;
      if (lamp) lamp.visible = opening > 0.5;
      const token = tokens.current[stall]!;
      if (token) token.visible = named && stall === own;
    }
    if (ribbon.current) ribbon.current.visible = partner !== undefined && open > 0.5;

    const ownFigure = toFigureSpace(SHUTTER_AT[own]!, DEX_AT, yaw, DEX_BODY);
    let lead = THREE.MathUtils.clamp(Math.atan2(ownFigure[0]!, ownFigure[2]!), -1, 1);
    if (partner !== undefined) {
      // On the complement beat he looks from his own stall across to its partner.
      const partnerFigure = toFigureSpace(SHUTTER_AT[partner]!, DEX_AT, yaw, DEX_BODY);
      const across = THREE.MathUtils.clamp(Math.atan2(partnerFigure[0]!, partnerFigure[2]!), -1, 1);
      lead = THREE.MathUtils.lerp(lead, across, smooth(u, 0.45, 0.62));
    }
    poseCharacter(rig, { time, stride: 0, turn: lead, nod: -0.14 + flick * 0.24 });
    const chestYaw = lead * CHEST_FOLLOW;
    const breath = rig.chest.current ? rig.chest.current.position.y : 0;
    const chestScale = rig.chest.current ? rig.chest.current.scale.x : 1;
    if (rig.chest.current) rig.chest.current.rotation.y = chestYaw;
    if (rig.root.current) rig.root.current.position.y = hop;
    const swingLeg = step.turn > 0 ? rig.leftLeg : rig.rightLeg;
    const swingShin = step.turn > 0 ? rig.leftShin : rig.rightShin;
    if (swingLeg.current) swingLeg.current.rotation.x = -0.45 * stepLift;
    if (swingShin.current) swingShin.current.rotation.x = 0.9 * stepLift;

    // The arms hang from the chest, so a stage-space target is re-expressed in
    // chest space: undo the figure's yaw and root hop, then the chest's breath,
    // turn and swell — the last two are what put the bolt a centimetre off the tip.
    const inChest = (target: Vec3): Vec3 => {
      const [x, y, z] = toFigureSpace(target, DEX_AT, yaw, DEX_BODY);
      const [cx, cy, cz] = rotY([x, y - hop - breath, z], -chestYaw);
      return [cx / chestScale, cy / chestScale, cz / chestScale];
    };
    const wand = mix(NAME_UP, inChest(SHUTTER_AT[own]!), flick);
    reachFor(rig.rightArm, rig.rightForearm, 1, wand, -0.12 * (1 - flick));
    // `keys[0]` of the pair is the west stall: on his right when he faces north.
    const left =
      partner !== undefined ? mix(LEFT_REST, inChest(SHUTTER_AT[partner]!), flick) : LEFT_REST;
    reachFor(rig.leftArm, rig.leftForearm, -1, left, -0.35 * (1 - flick));

    // The bolt: wand tip to shutter, a straight line. It only shows once the
    // arm is fully on target, so the analytic tip and the modelled wand agree.
    if (bolt.current) {
      const shown = flick >= 1 && u < 0.44;
      bolt.current.visible = shown;
      if (shown) {
        const shoulder = rotY(
          [SHOULDER_HALF * chestScale, SKELETON.shoulder * chestScale + breath, 0],
          chestYaw,
        );
        const [sx, sy, sz] = rotY([shoulder[0]!, shoulder[1]! + hop, shoulder[2]!], yaw);
        scratch.from.set(
          sx * DEX_BODY + DEX_AT[0]!,
          sy * DEX_BODY + DEX_AT[1]!,
          sz * DEX_BODY + DEX_AT[2]!,
        );
        scratch.to.fromArray(SHUTTER_AT[own]!);
        scratch.dir.subVectors(scratch.to, scratch.from);
        const span = Math.max(scratch.dir.length(), 1e-4);
        scratch.dir.divideScalar(span);
        const reach = WAND_REACH * chestScale * DEX_BODY;
        scratch.from.addScaledVector(scratch.dir, reach);
        const length = Math.max(0.012, (span - reach) * smooth(u, 0.3, 0.345));
        scratch.to.copy(scratch.from).addScaledVector(scratch.dir, length);
        bolt.current.position.lerpVectors(scratch.from, scratch.to, 0.5);
        bolt.current.quaternion.copy(scratch.quaternion.setFromUnitVectors(UP, scratch.dir));
        bolt.current.scale.set(1, length, 1);
      }
    }
  });

  return (
    <CityStage color={color}>
      {/* The focus: the one spot he calls from and never leaves. Painted, not lit — the accent is the lamp and the runes. */}
      <Cylinder
        position={[DEX_AT[0]!, STAGE_TOP + 0.004, DEX_AT[2]!]}
        radiusTop={0.16}
        height={0.008}
        segments={24}
        color="#f1e7ce"
        finish="stone"
        castShadow={false}
      />
      {STALL_INDICES.map((index) => (
        <Stall
          key={index}
          index={index}
          color={color}
          active={active}
          fine={fine}
          shutter={slots.shutter[index]!}
          lamp={slots.lamp[index]!}
        />
      ))}
      <group ref={ribbon} visible={false}>
        <Strut
          from={GLYPH_AT[PAIR[0]!]!}
          to={RIBBON_APEX}
          radius={0.01}
          color={color}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={1}
        />
        <Strut
          from={GLYPH_AT[PAIR[1]!]!}
          to={RIBBON_APEX}
          radius={0.01}
          color={color}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={1}
        />
        <Sphere
          position={RIBBON_APEX}
          radius={0.03}
          segments={10}
          color={PALETTE.lampCore}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={1.4}
          castShadow={false}
        />
      </group>
      {/* Parked short and inside the box: a bounds pass counts hidden meshes too, and the unit cylinder is a metre long. */}
      <group ref={bolt} visible={false} position={[0, 0.6, 0]} scale={[1, 0.012, 1]}>
        <Cylinder
          radiusTop={0.007}
          height={1}
          segments={6}
          color={PALETTE.lampCore}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={1.5}
          castShadow={false}
        />
      </group>
      <group ref={pivot} position={DEX_AT} rotation={[0, BEATS[0]!.yaw, 0]}>
        <Dex
          detail={detail}
          color={color}
          active={active}
          rig={rig}
          scale={DEX_SCALE}
          rightHold={<Wand active={active} tokens={slots.token} />}
        />
      </group>
    </CityStage>
  );
}
