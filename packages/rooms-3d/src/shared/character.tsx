/**
 * The figure every character anchor is built from.
 *
 * There used to be two of these — `Person` in the crossover museum's first set
 * and `Figure` in its second — and both were the same eleven-mesh mannequin: a
 * capsule torso, four tapered cylinders, two ball hands and a featureless head.
 * At the size a learner meets them, standing on a plinth an arm's length away in
 * the walk view, that reads as a shop dummy rather than as Sherlock.
 *
 * This one is articulated. Every joint that should bend is a `<group>` at the
 * joint, with the segment hanging off it, so a caller can rotate a shoulder and
 * get the whole arm — cuff, hand and fingers — moving with it. `useCharacterRig`
 * hands back the refs and `poseCharacter` drives a complete walk cycle from a
 * single clock, so an anchor animates the figure instead of sliding it.
 *
 * Three contracts from `anchorTypes.ts` hold here and are enforced by tests:
 * no lights, nothing random, and everything inside roughly a 1.3 m box above the
 * plinth. Two more come from the renderer: no negative scales, because a
 * mirrored transform is the one thing `StaticBatch` refuses to merge, and every
 * surface goes through the shared material cache in `resources.ts`.
 *
 * A sixth, added here: nothing on this figure smaller than about four
 * centimetres casts a shadow. Two lights in the room view cast, so every mesh
 * on a figure was drawn twice more per frame — and a coat button, an eyelid and
 * an eyebrow were paying that for a shadow no learner will ever resolve. The
 * silhouette that carries the figure is the torso, the head, the limbs and the
 * shoes; those still cast. Roughly thirty features per figure no longer do.
 */

import { useMemo, useRef, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import { shade, type FinishName } from './materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from './primitives';
import { Grounding } from './grounding';

export type CharacterDetail = 'low' | 'high';

/* ------------------------------------------------------------------ *
 * Skeleton landmarks
 *
 * Held as named constants because the anchors compose around them — a hat sits
 * on CROWN, a prop is handed to a wrist. Moving a number here moves every
 * character in the museum, which is the point.
 * ------------------------------------------------------------------ */
export const SKELETON = {
  ground: 0,
  ankle: 0.075,
  knee: 0.185,
  hip: 0.325,
  waist: 0.38,
  chest: 0.47,
  shoulder: 0.545,
  elbow: 0.44,
  wrist: 0.312,
  neck: 0.625,
  chin: 0.66,
  head: 0.74,
  crown: 0.875,
} as const;

/** Half the distance between the hips and between the shoulders. */
const HIP_X = 0.062;
const SHOULDER_X = 0.133;

export type CharacterRig = {
  root: RefObject<THREE.Group | null>;
  chest: RefObject<THREE.Group | null>;
  head: RefObject<THREE.Group | null>;
  leftArm: RefObject<THREE.Group | null>;
  rightArm: RefObject<THREE.Group | null>;
  leftForearm: RefObject<THREE.Group | null>;
  rightForearm: RefObject<THREE.Group | null>;
  leftLeg: RefObject<THREE.Group | null>;
  rightLeg: RefObject<THREE.Group | null>;
  leftShin: RefObject<THREE.Group | null>;
  rightShin: RefObject<THREE.Group | null>;
  lids: RefObject<THREE.Group | null>;
};

/** Creates the refs a character needs to be posed. Call it in the anchor. */
export function useCharacterRig(): CharacterRig {
  return {
    root: useRef<THREE.Group>(null),
    chest: useRef<THREE.Group>(null),
    head: useRef<THREE.Group>(null),
    leftArm: useRef<THREE.Group>(null),
    rightArm: useRef<THREE.Group>(null),
    leftForearm: useRef<THREE.Group>(null),
    rightForearm: useRef<THREE.Group>(null),
    leftLeg: useRef<THREE.Group>(null),
    rightLeg: useRef<THREE.Group>(null),
    leftShin: useRef<THREE.Group>(null),
    rightShin: useRef<THREE.Group>(null),
    lids: useRef<THREE.Group>(null),
  };
}

export type Pose = {
  /** Seconds. The only clock the pose reads. */
  time: number;
  /** 0 stands still, 1 is a full walk cycle. Anything between is a saunter. */
  stride?: number;
  /** Breathing amplitude when standing. Idle figures should still be alive. */
  breath?: number;
  /** Radians the head turns; the chest follows at a third of it. */
  turn?: number;
  /** Radians the head tilts down. */
  nod?: number;
  /** Phase offset, so two figures in one scene do not march in lockstep. */
  phase?: number;
  /** Set false to hold the eyes open — for a figure that must not blink. */
  blink?: boolean;
};

/**
 * Drives the whole figure from one clock.
 *
 * The arm swing is deliberately counter-phase to the leg on the same side and
 * runs at a slightly smaller amplitude, which is what stops a walk reading as a
 * march. The knee only bends on the back half of its own stride — a knee that
 * bends while the leg swings forward looks like a puppet.
 */
export function poseCharacter(rig: CharacterRig, pose: Pose): void {
  const { time, stride = 0, breath = 1, turn = 0, nod = 0, phase = 0, blink = true } = pose;
  const t = time * 2.6 + phase;
  const swing = Math.sin(t) * stride;
  const counter = Math.sin(t + Math.PI) * stride;

  if (rig.leftLeg.current) rig.leftLeg.current.rotation.x = swing * 0.62;
  if (rig.rightLeg.current) rig.rightLeg.current.rotation.x = counter * 0.62;
  // A knee folds only as the foot comes through, never as it reaches forward.
  // A positive leg angle swings the foot back: the figure faces +z.
  if (rig.leftShin.current) rig.leftShin.current.rotation.x = Math.max(0, swing) * 0.95;
  if (rig.rightShin.current) rig.rightShin.current.rotation.x = Math.max(0, counter) * 0.95;

  if (rig.leftArm.current) rig.leftArm.current.rotation.x = counter * 0.5;
  if (rig.rightArm.current) rig.rightArm.current.rotation.x = swing * 0.5;
  if (rig.leftForearm.current) rig.leftForearm.current.rotation.x = -Math.max(0, counter) * 0.45;
  if (rig.rightForearm.current) rig.rightForearm.current.rotation.x = -Math.max(0, swing) * 0.45;

  if (rig.chest.current) {
    // Breathing when still, a shoulder roll when walking — never both at once.
    const rise = stride > 0.05 ? 0 : Math.sin(time * 1.5 + phase) * 0.012 * breath;
    rig.chest.current.position.y = rise;
    rig.chest.current.rotation.y = swing * 0.12 + turn * 0.33;
    rig.chest.current.scale.setScalar(1 + (stride > 0.05 ? 0 : rise * 0.6));
  }
  if (rig.head.current) {
    rig.head.current.rotation.y = turn;
    rig.head.current.rotation.x = nod + Math.sin(time * 1.9 + phase) * 0.02;
  }
  if (rig.root.current) {
    // The body rises twice per stride — once per footfall.
    rig.root.current.position.y = Math.abs(Math.sin(t)) * 0.018 * stride;
    rig.root.current.rotation.z = Math.sin(t) * 0.03 * stride;
  }
  if (rig.lids.current) {
    // A blink is a fast shutter on a slow cycle, so it reads as involuntary.
    const cycle = (time * 0.42 + phase) % 1;
    const shut = blink && cycle > 0.955 ? 1 : 0;
    rig.lids.current.scale.y = shut ? 1 : 0.06;
    rig.lids.current.position.y = shut ? 0 : 0.012;
  }
}

/* ------------------------------------------------------------------ *
 * Parts
 * ------------------------------------------------------------------ */

/** A tapered segment hanging DOWN from its parent's origin, so the parent is the joint. */
function Segment({
  length,
  radius,
  taper = 0.82,
  color,
  finish = 'fabric',
  z = 0,
}: {
  length: number;
  radius: number;
  taper?: number;
  color: string;
  finish?: FinishName;
  z?: number;
}) {
  return (
    <Cylinder
      position={[0, -length / 2, z]}
      radiusTop={radius}
      radiusBottom={radius * taper}
      height={length}
      segments={10}
      color={color}
      finish={finish}
    />
  );
}

/**
 * A hand with a thumb.
 *
 * The old figure ended each arm in a sphere, which at plinth distance reads as a
 * ball on a stick. A palm, a thumb and one fused finger block is the least that
 * reads as a hand, and it is three meshes rather than one.
 */
function Hand({ side, skin, detail }: { side: 1 | -1; skin: string; detail: CharacterDetail }) {
  return (
    <group>
      <SoftBox
        size={[0.052, 0.072, 0.038]}
        radius={0.016}
        color={skin}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <SoftBox
            size={[0.02, 0.042, 0.024]}
            radius={0.009}
            position={[side * 0.03, 0.012, 0.012]}
            rotation={[0, 0, side * -0.5]}
            color={skin}
            finish="ceramic"
            castShadow={false}
          />
          <SoftBox
            size={[0.044, 0.038, 0.03]}
            radius={0.013}
            position={[0, -0.05, 0.002]}
            color={skin}
            finish="ceramic"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/** Sole, upper and a toe cap — a shoe rather than a slab. */
function Shoe({ color, detail }: { color: string; detail: CharacterDetail }) {
  return (
    <group>
      <SoftBox
        size={[0.088, 0.026, 0.185]}
        radius={0.011}
        position={[0, 0.013, 0.03]}
        color={shade(color, -0.35)}
        finish="polishedTimber"
      />
      <SoftBox
        size={[0.082, 0.055, 0.13]}
        radius={0.024}
        position={[0, 0.046, 0.012]}
        color={color}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <SoftBox
          size={[0.07, 0.032, 0.05]}
          radius={0.015}
          position={[0, 0.03, 0.098]}
          color={shade(color, 0.08)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * The face.
 *
 * Everything sits on the front of the skull and nothing pierces it. The lids are
 * their own group so `poseCharacter` can shut them without touching the eyes —
 * scaling a lid to nothing is what makes a blink cheap.
 */
function Face({
  skin,
  eye,
  detail,
  lids,
}: {
  skin: string;
  eye: string;
  detail: CharacterDetail;
  lids: RefObject<THREE.Group | null>;
}) {
  if (detail === 'low') {
    return (
      <>
        <Sphere
          position={[-0.044, 0.022, 0.098]}
          radius={0.017}
          segments={8}
          color="#20242c"
          finish="ceramic"
          castShadow={false}
        />
        <Sphere
          position={[0.044, 0.022, 0.098]}
          radius={0.017}
          segments={8}
          color="#20242c"
          finish="ceramic"
          castShadow={false}
        />
      </>
    );
  }
  const brow = shade(skin, -0.42);
  // Every feature is placed against the skull's actual surface rather than by
  // eye. The head is an ellipsoid with semi-axes 0.109 x 0.125 x 0.106, so the
  // face is at z 0.094 where the eyes sit and z 0.086 at the brow — put a
  // 0.026 ball at z 0.086 and it stands a centimetre proud of the face, which
  // is exactly the googly-eyed look this replaces.
  return (
    <>
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * 0.043, 0.022, 0.081]}>
          <Sphere
            radius={0.019}
            scale={[1, 0.76, 0.5]}
            segments={12}
            color="#f3efe8"
            finish="ceramic"
            castShadow={false}
          />
          <Sphere
            position={[0, 0, 0.009]}
            radius={0.0096}
            scale={[1, 1, 0.4]}
            segments={10}
            color={eye}
            finish="ceramic"
            castShadow={false}
          />
          <Sphere
            position={[0, 0, 0.0122]}
            radius={0.0042}
            scale={[1, 1, 0.35]}
            segments={8}
            color="#14171c"
            finish="ceramic"
            castShadow={false}
          />
        </group>
      ))}
      <group ref={lids} position={[0, 0.036, 0.076]}>
        {([-1, 1] as const).map((side) => (
          <SoftBox
            key={side}
            size={[0.047, 0.022, 0.018]}
            radius={0.008}
            position={[side * 0.045, 0, 0]}
            color={skin}
            finish="ceramic"
            castShadow={false}
          />
        ))}
      </group>
      {([-1, 1] as const).map((side) => (
        <SoftBox
          key={side}
          size={[0.038, 0.009, 0.013]}
          radius={0.0042}
          position={[side * 0.044, 0.044, 0.082]}
          rotation={[0, 0, side * 0.16]}
          color={brow}
          finish="fabric"
          castShadow={false}
        />
      ))}
      <SoftBox
        size={[0.025, 0.03, 0.026]}
        radius={0.011}
        position={[0, -0.012, 0.099]}
        color={shade(skin, 0.05)}
        finish="ceramic"
        castShadow={false}
      />
      <SoftBox
        size={[0.05, 0.011, 0.015]}
        radius={0.005}
        position={[0, -0.058, 0.09]}
        color={shade(skin, -0.32)}
        finish="ceramic"
        castShadow={false}
      />
      {([-1, 1] as const).map((side) => (
        <Sphere
          key={side}
          position={[side * 0.113, 0.006, -0.004]}
          radius={0.026}
          scale={[0.42, 1, 0.8]}
          segments={8}
          color={skin}
          finish="ceramic"
          castShadow={false}
        />
      ))}
    </>
  );
}

export type CharacterProps = {
  position?: Vec3 | undefined;
  rotation?: Vec3 | undefined;
  scale?: number | undefined;
  detail?: CharacterDetail;
  skin?: string;
  /** Jacket, robe, shirt — whatever the torso wears. */
  coat: string;
  /** Sleeves, when they differ from the coat. */
  sleeves?: string;
  trousers?: string;
  shoes?: string;
  /** `null` for a bald head. */
  hair?: string | null;
  eye?: string;
  /** Feet apart, for a figure that should read as planted. */
  stance?: 'wide' | 'narrow';
  /** Coat detail: lapels, buttons, belt. Off for a robe or a jumpsuit. */
  tailored?: boolean;
  /** Where the hands are held when the figure is NOT rigged. */
  leftHand?: Vec3 | undefined;
  rightHand?: Vec3 | undefined;
  /**
   * Faces the figure the other way.
   *
   * Implemented by reflecting the hand points rather than by a negative scale:
   * the body is symmetric apart from the arms, and a mirrored transform is the
   * one thing `StaticBatch` will not merge. Asymmetric `children` are the
   * caller's to reflect.
   */
  mirror?: boolean | undefined;
  rig?: CharacterRig | undefined;
  /** Hats, capes, props. Rendered in body space, at the end. */
  children?: ReactNode;
  /** Hung off the left wrist, so it travels with the arm swing. */
  leftHold?: ReactNode;
  rightHold?: ReactNode;
  /**
   * Colour of the surface under the feet. Given one, the figure gets a contact
   * patch: in the dollhouse and the walk view nothing casts a shadow, and a
   * figure with nothing under it reads as pasted onto the plinth rather than
   * standing on it. Off by default so an anchor that already sinks its figure
   * into scenery is not asked to explain itself.
   */
  grounded?: string;
};

/**
 * An articulated figure.
 *
 * Without a `rig` it renders in a fixed pose from `leftHand`/`rightHand`, which
 * is how the older anchors composed their characters and still works. With a
 * rig, the arms and legs hang from real joints and `poseCharacter` moves them.
 */
export function Character({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  detail = 'high',
  skin = '#c98f63',
  coat,
  sleeves,
  trousers = '#2a3242',
  shoes = '#241c19',
  hair = '#33241c',
  eye = '#4a6b7c',
  stance = 'narrow',
  tailored = true,
  leftHand,
  rightHand,
  mirror = false,
  rig,
  children,
  leftHold,
  rightHold,
  grounded,
}: CharacterProps) {
  const sleeve = sleeves ?? coat;
  const fine = detail === 'high';
  const footX = stance === 'wide' ? 0.098 : HIP_X;

  // A fixed-pose figure aims its arms at the given hand points; a rigged one
  // hangs them straight down and lets `poseCharacter` place them.
  const armAim = useMemo(() => {
    const reflect = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
    const near = mirror && rightHand ? reflect(rightHand) : leftHand;
    const far = mirror && leftHand ? reflect(leftHand) : rightHand;
    const aim = (hand: Vec3 | undefined, side: 1 | -1) => {
      if (!hand) return { pitch: 0, roll: 0 };
      const dx = hand[0] - side * SHOULDER_X;
      const dy = hand[1] - SKELETON.shoulder;
      const dz = hand[2];
      return { pitch: Math.atan2(dz, -dy), roll: Math.atan2(-dx, -dy) };
    };
    return { left: aim(near, -1), right: aim(far, 1) };
  }, [leftHand, rightHand, mirror]);

  const upperArm = SKELETON.shoulder - SKELETON.elbow;
  const forearm = SKELETON.elbow - SKELETON.wrist;
  const thigh = SKELETON.hip - SKELETON.knee;
  const shin = SKELETON.knee - SKELETON.ankle;

  const leg = (
    side: 1 | -1,
    hip: RefObject<THREE.Group | null>,
    knee: RefObject<THREE.Group | null>,
  ) => (
    <group ref={hip} position={[side * HIP_X, SKELETON.hip, 0]}>
      <Segment length={thigh} radius={0.049} color={trousers} />
      <group ref={knee} position={[0, -thigh, 0]}>
        <Segment length={shin} radius={0.04} taper={0.9} color={trousers} />
        <group position={[side * (footX - HIP_X), -shin - SKELETON.ankle + 0.006, 0]}>
          <Shoe color={shoes} detail={detail} />
        </group>
      </group>
    </group>
  );

  const arm = (
    side: 1 | -1,
    shoulder: RefObject<THREE.Group | null>,
    elbow: RefObject<THREE.Group | null>,
    aim: { pitch: number; roll: number },
    hold: ReactNode,
  ) => (
    <group
      ref={shoulder}
      position={[side * SHOULDER_X, SKELETON.shoulder, 0]}
      rotation={rig ? [0, 0, 0] : [aim.pitch, 0, aim.roll]}
    >
      {fine ? (
        <Sphere
          radius={0.043}
          scale={[1, 0.84, 1]}
          segments={10}
          color={sleeve}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
      <Segment length={upperArm} radius={0.042} color={sleeve} />
      <group ref={elbow} position={[0, -upperArm, 0]}>
        <Segment length={forearm} radius={0.033} taper={0.92} color={sleeve} />
        {fine ? (
          <Cylinder
            position={[0, -forearm + 0.018, 0]}
            radiusTop={0.036}
            radiusBottom={0.036}
            height={0.026}
            segments={10}
            color={shade(sleeve, 0.14)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
        <group position={[0, -forearm - 0.03, 0]}>
          <Hand side={side} skin={skin} detail={detail} />
          {hold}
        </group>
      </group>
    </group>
  );

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Outside the rig root on purpose: the body rises twice per stride, and
          a contact shadow that rises with it stops being a contact. */}
      {grounded ? <Grounding radius={0.17} on={grounded} detail={detail} /> : null}
      <group ref={rig?.root ?? null}>
        {leg(-1, rig?.leftLeg ?? noRef, rig?.leftShin ?? noRef)}
        {leg(1, rig?.rightLeg ?? noRef, rig?.rightShin ?? noRef)}

        {/* Hips, so the trousers do not end in mid-air under the coat. */}
        <SoftBox
          size={[0.185, 0.09, 0.125]}
          radius={0.038}
          position={[0, SKELETON.hip + 0.012, 0]}
          color={trousers}
          finish="fabric"
        />

        <group ref={rig?.chest ?? null}>
          <SoftBox
            size={[0.225, 0.085, 0.135]}
            radius={0.04}
            position={[0, SKELETON.waist, 0]}
            color={coat}
            finish="fabric"
          />
          <SoftBox
            size={[0.246, 0.19, 0.148]}
            radius={0.052}
            position={[0, SKELETON.chest + 0.01, 0]}
            color={coat}
            finish="fabric"
          />

          {tailored && fine ? (
            <>
              {/* Lapels, cut back from the collar to the sternum. */}
              {([-1, 1] as const).map((side) => (
                <SoftBox
                  key={side}
                  size={[0.052, 0.14, 0.022]}
                  radius={0.008}
                  position={[side * 0.052, SKELETON.chest + 0.026, 0.072]}
                  rotation={[0, 0, side * 0.19]}
                  color={shade(coat, -0.16)}
                  finish="fabric"
                  castShadow={false}
                />
              ))}
              {[0, 1, 2].map((index) => (
                <Sphere
                  key={index}
                  position={[0, SKELETON.chest - 0.014 - index * 0.042, 0.076]}
                  radius={0.011}
                  scale={[1, 1, 0.45]}
                  segments={8}
                  color={shade(coat, 0.3)}
                  finish="brass"
                  castShadow={false}
                />
              ))}
              <Box
                size={[0.235, 0.03, 0.142]}
                position={[0, SKELETON.waist - 0.03, 0]}
                color={shade(trousers, -0.24)}
                finish="polishedTimber"
                castShadow={false}
              />
              <Box
                size={[0.042, 0.03, 0.018]}
                position={[0, SKELETON.waist - 0.03, 0.074]}
                color="#b9922f"
                finish="brass"
                castShadow={false}
              />
            </>
          ) : null}

          {arm(-1, rig?.leftArm ?? noRef, rig?.leftForearm ?? noRef, armAim.left, leftHold)}
          {arm(1, rig?.rightArm ?? noRef, rig?.rightForearm ?? noRef, armAim.right, rightHold)}

          <Cylinder
            position={[0, SKELETON.neck - 0.018, 0]}
            radiusTop={0.036}
            radiusBottom={0.042}
            height={0.075}
            segments={10}
            color={skin}
            finish="ceramic"
          />
          {fine ? (
            <SoftBox
              size={[0.15, 0.045, 0.115]}
              radius={0.02}
              position={[0, SKELETON.neck - 0.052, 0.004]}
              color={shade(coat, -0.1)}
              finish="fabric"
              castShadow={false}
            />
          ) : null}

          <group ref={rig?.head ?? null} position={[0, SKELETON.head, 0]}>
            <Sphere
              radius={0.118}
              scale={[0.92, 1.06, 0.9]}
              segments={16}
              color={skin}
              finish="ceramic"
            />
            {/* Jaw, so the head is not a single ball. */}
            <SoftBox
              size={[0.152, 0.078, 0.15]}
              radius={0.05}
              position={[0, -0.062, 0.012]}
              color={skin}
              finish="ceramic"
            />
            <Face skin={skin} eye={eye} detail={detail} lids={rig?.lids ?? noRef} />
            {hair ? (
              <>
                <Sphere
                  position={[0, 0.03, -0.01]}
                  radius={0.127}
                  scale={[0.97, 0.82, 0.97]}
                  segments={14}
                  color={hair}
                  finish="fabric"
                />
                {fine ? (
                  <>
                    <SoftBox
                      size={[0.18, 0.05, 0.05]}
                      radius={0.022}
                      position={[0, 0.078, 0.07]}
                      rotation={[0.24, 0, 0]}
                      color={hair}
                      finish="fabric"
                    />
                    <Sphere
                      position={[0, 0.006, -0.078]}
                      radius={0.088}
                      scale={[0.9, 0.85, 0.6]}
                      segments={12}
                      color={shade(hair, -0.08)}
                      finish="fabric"
                    />
                  </>
                ) : null}
              </>
            ) : null}
          </group>
        </group>
        {children}
      </group>
    </group>
  );
}

/** A ref that is never attached — lets an unrigged figure share one code path. */
const noRef = { current: null } as RefObject<THREE.Group | null>;
