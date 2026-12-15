/**
 * Top K — the podium.
 *
 * A shot evicts the trophy it beats, so only the best K stay on the podium.
 */

import { useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  Character,
  poseCharacter,
  SKELETON,
  useCharacterRig,
  type CharacterDetail,
  type CharacterRig,
} from '@linearbits/rooms-3d/shared/character';
import { Digit, SegmentedRing, glow } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

function Basketball({
  position = [0, 0, 0],
  scale = 1,
  color = '#d9792c',
  score,
}: {
  position?: Vec3;
  scale?: number;
  color?: string;
  score?: readonly [number, number];
}) {
  return (
    <group position={position} scale={scale}>
      <Sphere radius={0.09} segments={16} color={color} finish="fabric" />
      <SegmentedRing radius={0.091} tube={0.006} color="#2d211b" finish="fabric" />
      <SegmentedRing
        radius={0.091}
        tube={0.006}
        rotation={[Math.PI / 2, 0, 0]}
        color="#2d211b"
        finish="fabric"
      />
      {score ? (
        <group position={[0, 0, 0.094]}>
          <Digit value={score[0]} position={[-0.017, 0, 0]} scale={0.25} color="#fff4d7" />
          <Digit value={score[1]} position={[0.017, 0, 0]} scale={0.25} color="#fff4d7" />
        </group>
      ) : null}
    </group>
  );
}

/** Plinth, plate, stem, bowl, two handles and a lid — a cup, not a goblet. */
function Trophy({
  scale = 1,
  metal,
  detail,
}: {
  scale?: number;
  metal: string;
  detail: CharacterDetail;
}) {
  return (
    <group scale={scale}>
      <SoftBox
        size={[0.1, 0.028, 0.1]}
        radius={0.006}
        position={[0, 0.014, 0]}
        color="#3a2a1e"
        finish="polishedTimber"
      />
      <SoftBox
        size={[0.078, 0.02, 0.078]}
        radius={0.005}
        position={[0, 0.038, 0]}
        color={shade(metal, -0.14)}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.072, 0]}
        radiusTop={0.014}
        radiusBottom={0.024}
        height={0.048}
        segments={10}
        color={metal}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.122, 0]}
        radiusTop={0.055}
        radiusBottom={0.026}
        height={0.062}
        segments={12}
        color={metal}
        finish="brass"
      />
      {detail === 'high' ? (
        <>
          {([-1, 1] as const).map((side) => (
            <SegmentedRing
              key={side}
              position={[side * 0.058, 0.126, 0]}
              rotation={[Math.PI / 2, 0, side * 0.4]}
              radius={0.024}
              tube={0.007}
              color={metal}
            />
          ))}
          <Sphere
            position={[0, 0.164, 0]}
            radius={0.017}
            segments={10}
            color={metal}
            finish="brass"
          />
          <Box
            size={[0.056, 0.018, 0.006]}
            position={[0, 0.03, 0.052]}
            color="#efe4c6"
            finish="paintedTrim"
          />
        </>
      ) : null}
    </group>
  );
}

function Jordan({
  color,
  active,
  detail,
  rig,
  rightHold,
}: {
  color: string;
  active: boolean;
  detail: CharacterDetail;
  rig?: CharacterRig;
  rightHold?: ReactNode;
}) {
  const fine = detail === 'high';
  return (
    <Character
      grounded="#20242b"
      scale={0.86}
      detail={detail}
      rig={rig}
      rightHold={rightHold}
      skin="#74402c"
      coat="#c9232c"
      sleeves="#74402c"
      trousers="#c9232c"
      shoes="#f2efe6"
      hair={null}
      eye="#3d2b21"
      tailored={false}
      stance="wide"
      leftHand={rig ? undefined : [-0.27, 0.63, 0.04]}
      rightHand={rig ? undefined : [0.35, 0.72, 0.06]}
    >
      {/* Vest, number, side stripes — the kit, over bare arms. */}
      <Box
        size={[0.18, 0.025, 0.025]}
        position={[0, SKELETON.chest + 0.09, 0.078]}
        color="#f4f1e5"
        finish="fabric"
      />
      <Digit
        value={2}
        position={[-0.04, SKELETON.chest - 0.04, 0.077]}
        scale={0.55}
        color="#f4f1e5"
      />
      <Digit
        value={3}
        position={[0.04, SKELETON.chest - 0.04, 0.077]}
        scale={0.55}
        color="#f4f1e5"
      />
      {([-1, 1] as const).map((side) => (
        <Box
          key={side}
          size={[0.03, 0.19, 0.02]}
          position={[side * 0.112, SKELETON.chest - 0.03, 0.07]}
          color="#17191e"
          finish="fabric"
        />
      ))}
      {([-1, 1] as const).map((side) => (
        <Box
          key={side}
          size={[0.028, 0.16, 0.02]}
          position={[side * 0.09, SKELETON.hip - 0.04, 0.066]}
          color="#17191e"
          finish="fabric"
        />
      ))}
      {fine ? (
        <>
          <Cylinder
            position={[0, SKELETON.head + 0.056, 0]}
            radiusTop={0.118}
            radiusBottom={0.116}
            height={0.038}
            segments={14}
            color={color}
            finish="fabric"
            {...glow(color, active, 0.7)}
          />
          <SoftBox
            size={[0.25, 0.055, 0.16]}
            radius={0.024}
            position={[0, SKELETON.neck - 0.048, 0.004]}
            color="#a41c24"
            finish="fabric"
          />
        </>
      ) : null}
    </Character>
  );
}

export function TopKCrossover({ color, active, detail }: AnchorProps) {
  const rig = useCharacterRig();
  const held = useRef<THREE.Group>(null);
  const shot = useRef<THREE.Group>(null);
  const evicted = useRef<THREE.Group>(null);
  const hi = detail === 'high';
  const podium: Array<{ x: number; height: number; place: number; metal: string }> = [
    { x: 0.44, height: 0.16, place: 3, metal: '#a96c3d' },
    { x: 0.09, height: 0.24, place: 2, metal: PALETTE.steel },
    { x: 0.265, height: 0.34, place: 1, metal: '#d4ad48' },
  ];

  useActiveFrame(active, (state) => {
    const time = active ? state.clock.elapsedTime : 0;
    const cycle = active ? (time * 0.26) % 1 : 0;
    // Crouch, extend, release, follow through — four beats of one motion.
    const crouch =
      THREE.MathUtils.smoothstep(cycle, 0.02, 0.2) - THREE.MathUtils.smoothstep(cycle, 0.2, 0.34);
    const extend = THREE.MathUtils.smoothstep(cycle, 0.2, 0.38);
    const release = THREE.MathUtils.smoothstep(cycle, 0.36, 0.42);
    const follow = extend * (1 - THREE.MathUtils.smoothstep(cycle, 0.62, 0.82));
    const flight = THREE.MathUtils.smoothstep(cycle, 0.4, 0.76);

    poseCharacter(rig, { time, stride: 0, turn: 0.22 - extend * 0.1, nod: -0.16 - extend * 0.2 });
    if (rig.root.current) rig.root.current.position.y = -crouch * 0.09 + extend * 0.03;
    if (rig.chest.current) rig.chest.current.rotation.x = crouch * 0.18 - extend * 0.05;
    ([rig.leftLeg, rig.rightLeg] as const).forEach((leg) => {
      if (leg.current) leg.current.rotation.x = -crouch * 0.5;
    });
    ([rig.leftShin, rig.rightShin] as const).forEach((shin) => {
      if (shin.current) shin.current.rotation.x = crouch * 0.95;
    });
    if (rig.rightArm.current) {
      rig.rightArm.current.rotation.x = -0.5 - extend * 2.05;
      rig.rightArm.current.rotation.z = 0.22 - extend * 0.1;
    }
    // The forearm straightens into the release, then snaps over: the flick.
    if (rig.rightForearm.current)
      rig.rightForearm.current.rotation.x = -1.5 + extend * 1.5 + follow * 0.45;
    if (rig.leftArm.current) {
      rig.leftArm.current.rotation.x = -0.45 - extend * 1.3;
      rig.leftArm.current.rotation.z = -0.3 - extend * 0.25;
    }
    if (rig.leftForearm.current) rig.leftForearm.current.rotation.x = -1.1 + extend * 0.5;

    if (held.current) held.current.visible = !active || release < 0.5;
    if (shot.current) {
      shot.current.visible = active && release >= 0.5 && cycle < 0.92;
      shot.current.position.x = THREE.MathUtils.lerp(-0.28, 0.265, flight);
      shot.current.position.y =
        THREE.MathUtils.lerp(0.78, 0.56, flight) + Math.sin(flight * Math.PI) * 0.38;
      shot.current.position.z = THREE.MathUtils.lerp(0.16, 0.02, flight);
      shot.current.rotation.z = flight * Math.PI * 3;
    }
    // Something has to leave when something better arrives: the third-place
    // trophy tips off its step the moment the new ball lands.
    if (evicted.current) {
      const pop =
        THREE.MathUtils.smoothstep(cycle, 0.7, 0.88) *
        (1 - THREE.MathUtils.smoothstep(cycle, 0.93, 1));
      evicted.current.position.x = pop * 0.18;
      evicted.current.position.y = pop * 0.1 - pop * pop * 0.4;
      evicted.current.rotation.z = -pop * 1.9;
      evicted.current.scale.setScalar(Math.max(0.001, 1 - pop * 0.85));
    }
  });

  return (
    <group>
      <SoftBox
        size={[1.23, 0.07, 0.52]}
        radius={0.025}
        position={[0, 0.035, 0]}
        color="#20242b"
        finish="paintedTrim"
      />
      <group position={[-0.42, 0.07, 0]} rotation={[0, 0.34, 0]}>
        <Jordan
          color={color}
          active={active}
          detail={detail}
          rig={rig}
          // The ball rides the wrist until the release, so the shot throws it
          // rather than handing it to a second animation.
          rightHold={
            <group ref={held} position={[0, -0.075, 0.02]}>
              <Basketball color={color} scale={0.62} score={[9, 9]} />
            </group>
          }
        />
      </group>

      {/* The podium: three numbered steps on one carpeted base. */}
      <SoftBox
        size={[0.62, 0.03, 0.3]}
        radius={0.008}
        position={[0.265, 0.085, 0]}
        color="#5c1f28"
        finish="fabric"
      />
      {podium.map((step) => (
        <group key={step.place} position={[step.x, 0.1, 0]}>
          <SoftBox
            size={[0.165, step.height, 0.24]}
            radius={0.012}
            position={[0, step.height / 2, 0]}
            color="#2f3846"
            finish="paintedTrim"
          />
          <SoftBox
            size={[0.175, 0.022, 0.25]}
            radius={0.008}
            position={[0, step.height, 0]}
            color={PALETTE.brass}
            finish="brass"
          />
          <Digit
            value={step.place}
            position={[0, step.height * 0.5, 0.125]}
            scale={0.62}
            color="#e6dcc4"
          />
          {step.place === 3 ? (
            <group ref={evicted} position={[0, step.height + 0.02, 0]}>
              <Trophy metal={step.metal} detail={detail} scale={0.9} />
            </group>
          ) : (
            <group position={[0, step.height + 0.02, 0]}>
              <Trophy metal={step.metal} detail={detail} scale={step.place === 1 ? 1.1 : 0.95} />
            </group>
          )}
        </group>
      ))}

      <group ref={shot} position={[-0.28, 0.78, 0.16]}>
        <Basketball color={color} scale={0.8} score={[9, 9]} />
      </group>
      {hi ? (
        <>
          <Basketball position={[0.56, 0.1, -0.18]} scale={0.45} color="#6b5850" score={[3, 2]} />
          <Basketball position={[0.42, 0.09, -0.21]} scale={0.38} color="#5a554f" score={[2, 3]} />
        </>
      ) : null}
    </group>
  );
}
