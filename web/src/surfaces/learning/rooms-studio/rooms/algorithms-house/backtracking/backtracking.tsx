/**
 * Alice — backtracking.
 *
 * A strange door is tried, it dead-ends, and she backs out to choose another.
 */

import { useRef } from 'react';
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
import { Cone, Link, Stage, reachFor } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

/** Cased frame, panelled leaf, hinges, an escutcheon — and the bar when shut. */
function StrangeDoor({
  position,
  scale = 1,
  doorColor,
  blocked,
  fine,
}: {
  position: Vec3;
  scale?: number;
  doorColor: string;
  blocked?: boolean;
  fine: boolean;
}) {
  return (
    <group position={position} scale={scale}>
      <Box
        size={[0.31, 0.58, 0.08]}
        position={[0, 0.29, 0]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      <Box
        size={[0.37, 0.05, 0.1]}
        position={[0, 0.6, 0]}
        color={shade(PALETTE.walnutDark, 0.16)}
        finish="timber"
      />
      <SoftBox
        size={[0.25, 0.51, 0.035]}
        radius={0.025}
        position={[0, 0.27, 0.055]}
        color={doorColor}
        finish="polishedTimber"
      />
      <Box
        size={[0.16, 0.16, 0.014]}
        position={[0, 0.4, 0.075]}
        color={shade(doorColor, 0.14)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[0.16, 0.16, 0.014]}
        position={[0, 0.15, 0.075]}
        color={shade(doorColor, 0.14)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Sphere position={[0.08, 0.28, 0.09]} radius={0.025} color={PALETTE.brass} finish="brass" />
      {fine ? (
        <>
          <Cylinder
            position={[0.08, 0.28, 0.076]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.038}
            radiusBottom={0.038}
            height={0.012}
            segments={12}
            color={PALETTE.brassDark}
            finish="brass"
          />
          {[0.44, 0.13].map((y) => (
            <Cylinder
              key={y}
              position={[-0.125, y, 0.05]}
              radiusTop={0.014}
              radiusBottom={0.014}
              height={0.05}
              segments={8}
              color={PALETTE.brassDark}
              finish="brass"
            />
          ))}
        </>
      ) : null}
      {blocked ? (
        <>
          <Box
            size={[0.31, 0.035, 0.04]}
            position={[0, 0.29, 0.095]}
            rotation={[0, 0, 0.65]}
            color="#d4463d"
            finish="ceramic"
          />
          <Box
            size={[0.31, 0.035, 0.04]}
            position={[0, 0.29, 0.095]}
            rotation={[0, 0, -0.65]}
            color="#d4463d"
            finish="ceramic"
          />
        </>
      ) : null}
    </group>
  );
}

type AliceStep = {
  x: number;
  z: number;
  heading: number;
  stride: number;
  reach: number;
  open: number;
};

/**
 * Choose, explore, unchoose.
 *
 * Written as a pure function of the phase so the whole loop is legible in one
 * place: she commits to the left door, finds it barred, rewinds along the same
 * path she came in on, and only then takes the other branch.
 */
function alicePath(phase: number): AliceStep {
  // She stops an arm's length short of each door rather than inside its frame.
  const home = { x: 0, z: 0.38 };
  const left = { x: -0.33, z: -0.05 };
  const right = { x: 0.33, z: -0.09 };
  const towards = (
    from: { x: number; z: number },
    to: { x: number; z: number },
    t: number,
    stride: number,
  ): AliceStep => ({
    x: THREE.MathUtils.lerp(from.x, to.x, t),
    z: THREE.MathUtils.lerp(from.z, to.z, t),
    heading: Math.atan2(to.x - from.x, to.z - from.z),
    stride,
    reach: 0,
    open: 0,
  });
  if (phase < 1.5) return towards(home, left, phase / 1.5, 1);
  if (phase < 2.6) {
    // At the dead end: hand on the knob, and it does not turn.
    return { ...towards(home, left, 1, 0), reach: Math.sin(((phase - 1.5) / 1.1) * Math.PI) };
  }
  // Rewound, not teleported: she walks the same corridor back out.
  if (phase < 4) return towards(left, home, (phase - 2.6) / 1.4, 0.85);
  if (phase < 5.5) return towards(home, right, (phase - 4) / 1.5, 1);
  const t = (phase - 5.5) / 1.5;
  return {
    ...towards(home, right, 1, 0),
    reach: Math.min(1, t * 2.4),
    open: THREE.MathUtils.smoothstep(t, 0.35, 0.8),
  };
}

function Alice({ detail, rig }: { detail: CharacterDetail; rig: CharacterRig }) {
  const fine = detail === 'high';
  return (
    <Character
      scale={0.52}
      detail={detail}
      rig={rig}
      skin="#edbd94"
      coat="#4f9ed7"
      trousers="#f3f1e7"
      shoes="#2b2f38"
      hair="#f2d15d"
      eye="#4d7f9c"
      stance="narrow"
      tailored={false}
    >
      <Cone
        position={[0, SKELETON.waist - 0.16, 0]}
        radius={0.23}
        height={0.4}
        segments={16}
        color="#4f9ed7"
        finish="fabric"
      />
      {/* Pinafore: front panel, two straps, a sash and a bow. */}
      <SoftBox
        size={[0.15, 0.22, 0.02]}
        radius={0.02}
        position={[0, SKELETON.chest - 0.05, 0.072]}
        color="#f7f3e6"
        finish="fabric"
      />
      <Cone
        position={[0, SKELETON.waist - 0.15, 0.03]}
        radius={0.19}
        height={0.34}
        segments={14}
        color="#f7f3e6"
        finish="fabric"
      />
      {([-1, 1] as const).map((side) => (
        <SoftBox
          key={side}
          size={[0.04, 0.15, 0.02]}
          radius={0.009}
          position={[side * 0.066, SKELETON.shoulder - 0.04, 0.062]}
          rotation={[0, 0, side * 0.12]}
          color="#f7f3e6"
          finish="fabric"
        />
      ))}
      <Box
        size={[0.2, 0.028, 0.13]}
        position={[0, SKELETON.waist - 0.03, 0]}
        color="#f7f3e6"
        finish="fabric"
      />
      {/* Hair band, sitting on the crown rather than floating over it. */}
      <Box
        size={[0.23, 0.028, 0.026]}
        position={[0, SKELETON.crown - 0.05, 0.03]}
        color="#151719"
        finish="fabric"
      />
      {fine ? (
        <>
          <Sphere
            position={[0, SKELETON.waist - 0.02, -0.085]}
            radius={0.05}
            scale={[1.5, 0.8, 0.6]}
            segments={9}
            color="#f7f3e6"
            finish="fabric"
          />
          {([-1, 1] as const).map((side) => (
            <Sphere
              key={side}
              position={[side * 0.115, SKELETON.head - 0.05, -0.02]}
              radius={0.07}
              scale={[0.7, 1.5, 0.8]}
              segments={11}
              color="#f2d15d"
              finish="fabric"
            />
          ))}
          <Cylinder
            position={[0, SKELETON.neck - 0.05, 0.01]}
            radiusTop={0.098}
            radiusBottom={0.098}
            height={0.026}
            segments={14}
            color="#f7f3e6"
            finish="fabric"
          />
        </>
      ) : null}
    </Character>
  );
}

export function AliceBacktrackingAnchor({ color, active, detail }: AnchorProps) {
  const alice = useRef<THREE.Group>(null);
  const openDoor = useRef<THREE.Group>(null);
  const rig = useCharacterRig();
  const fine = detail === 'high';

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const step = active
      ? alicePath((time * 0.7) % 7)
      : { x: 0, z: 0.38, heading: 0, stride: 0, reach: 0, open: 0 };
    if (alice.current) {
      alice.current.position.set(step.x, 0.09, step.z);
      alice.current.rotation.y = step.heading;
    }
    if (openDoor.current) openDoor.current.rotation.y = -0.95 * step.open;

    // She looks at the door she is about to try, and reaches for its handle.
    poseCharacter(rig, {
      time,
      stride: step.stride,
      turn: step.reach * 0.24,
      nod: step.reach * 0.12,
    });
    if (step.reach > 0.01) {
      // Knob height, an arm's length ahead: the handle she tries and it sticks.
      const wobble = Math.sin(time * 5) * 0.05 * step.reach;
      reachFor(rig.rightArm, rig.rightForearm, 1, [0.14, 0.43 + wobble, 0.34], -0.35);
      if (rig.leftArm.current) rig.leftArm.current.rotation.set(-0.2, 0, -0.24);
    }
  });

  return (
    <Stage color={color}>
      <Link
        from={[0, 0.105, 0.38]}
        to={[-0.4, 0.105, -0.2]}
        radius={0.022}
        color="#d4463d"
        finish="ceramic"
      />
      <Link
        from={[0, 0.105, 0.38]}
        to={[0.4, 0.105, -0.26]}
        radius={0.022}
        color={color}
        finish="ceramic"
        emissive={color}
        emissiveIntensity={active ? 0.8 : 0.18}
      />
      <StrangeDoor
        position={[-0.42, 0.08, -0.28]}
        scale={0.8}
        doorColor="#6f45a7"
        blocked
        fine={fine}
      />
      <group position={[0.42, 0.08, -0.34]} scale={0.9}>
        <Box
          size={[0.34, 0.62, 0.09]}
          position={[0, 0.31, 0]}
          color={PALETTE.walnutDark}
          finish="timber"
        />
        <Box
          size={[0.4, 0.055, 0.11]}
          position={[0, 0.64, 0]}
          color={shade(PALETTE.walnutDark, 0.16)}
          finish="timber"
        />
        <group ref={openDoor} position={[-0.14, 0.04, 0.06]}>
          <SoftBox
            size={[0.28, 0.53, 0.035]}
            radius={0.025}
            position={[0.14, 0.265, 0]}
            color={color}
            finish="polishedTimber"
            emissive={color}
            emissiveIntensity={active ? 0.55 : 0.12}
          />
          <Sphere
            position={[0.23, 0.27, 0.035]}
            radius={0.024}
            color={PALETTE.brass}
            finish="brass"
          />
          {fine ? (
            <>
              <Box
                size={[0.17, 0.17, 0.014]}
                position={[0.14, 0.39, 0.026]}
                color={shade(color, 0.16)}
                finish="polishedTimber"
                castShadow={false}
              />
              <Box
                size={[0.17, 0.17, 0.014]}
                position={[0.14, 0.14, 0.026]}
                color={shade(color, 0.16)}
                finish="polishedTimber"
                castShadow={false}
              />
            </>
          ) : null}
        </group>
      </group>
      {fine ? (
        <StrangeDoor
          position={[0, 0.08, -0.5]}
          scale={0.56}
          doorColor="#e58b3e"
          blocked
          fine={false}
        />
      ) : null}
      <group ref={alice} position={[0, 0.09, 0.38]}>
        <Alice detail={detail} rig={rig} />
      </group>
    </Stage>
  );
}
