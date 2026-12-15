/**
 * Sort, then solve — Cinderella and the slipper.
 *
 * A heap of shoes is put in order before anybody goes looking for the match.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, shade, type FinishName } from '@linearbits/rooms-3d/shared/materials';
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
import { MeshCone, SegmentedRing, glow } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

/** Sole, heel, vamp, toe cap and a strap — a shoe rather than three wedges. */
function Shoe({
  position,
  scale = 1,
  color,
  glass = false,
  rotation = [0, 0, 0],
  detail = 'high',
}: {
  position: Vec3;
  scale?: number;
  color: string;
  glass?: boolean;
  rotation?: Vec3;
  detail?: CharacterDetail;
}) {
  const finish: FinishName = glass ? 'glass' : 'fabric';
  const clear = glass ? { opacity: 0.55, transparent: true } : {};
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <SoftBox
        size={[0.25, 0.028, 0.1]}
        radius={0.012}
        position={[0.02, 0.012, 0]}
        color={glass ? color : shade(color, -0.3)}
        finish={glass ? 'glass' : 'polishedTimber'}
        {...clear}
      />
      <SoftBox
        size={[0.16, 0.075, 0.095]}
        radius={0.03}
        position={[0.06, 0.055, 0]}
        color={color}
        finish={finish}
        {...clear}
      />
      <SoftBox
        size={[0.11, 0.15, 0.098]}
        radius={0.03}
        position={[-0.07, 0.085, 0]}
        color={color}
        finish={finish}
        {...clear}
      />
      <Cylinder
        position={[-0.1, -0.028, 0]}
        radiusTop={0.026}
        radiusBottom={0.018}
        height={0.08}
        segments={8}
        color={glass ? color : shade(color, -0.3)}
        finish={glass ? 'glass' : 'polishedTimber'}
        {...clear}
      />
      {detail === 'high' ? (
        <>
          <SoftBox
            size={[0.07, 0.04, 0.09]}
            radius={0.018}
            position={[0.115, 0.03, 0]}
            color={shade(color, 0.12)}
            finish={finish}
            {...clear}
          />
          <Box
            size={[0.018, 0.05, 0.1]}
            position={[-0.02, 0.08, 0]}
            rotation={[0, 0, 0.2]}
            color={shade(color, 0.18)}
            finish={finish}
            {...clear}
          />
        </>
      ) : null}
    </group>
  );
}

/** Velvet cushion on a low stool: piping, tassels, turned legs. */
function Cushion({
  color,
  active,
  detail,
}: {
  color: string;
  active: boolean;
  detail: CharacterDetail;
}) {
  const fine = detail === 'high';
  return (
    <group>
      <Cylinder
        position={[0, 0.055, 0]}
        radiusTop={0.13}
        radiusBottom={0.145}
        height={0.03}
        segments={14}
        color="#4b2c3a"
        finish="polishedTimber"
      />
      {[0, 1, 2].map((index) => {
        const angle = (index / 3) * Math.PI * 2;
        return (
          <Cylinder
            key={index}
            position={[Math.sin(angle) * 0.09, 0.02, Math.cos(angle) * 0.09]}
            radiusTop={0.014}
            radiusBottom={0.02}
            height={0.04}
            segments={8}
            color="#3a2029"
            finish="polishedTimber"
          />
        );
      })}
      <SoftBox
        size={[0.24, 0.06, 0.2]}
        radius={0.028}
        position={[0, 0.1, 0]}
        color="#7d2f45"
        finish="fabric"
      />
      <SegmentedRing
        position={[0, 0.078, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.115}
        tube={0.012}
        color="#d8b45c"
        finish="fabric"
        emissive={color}
        emissiveIntensity={active ? 0.16 : 0.02}
      />
      {fine
        ? ([-1, 1] as const).flatMap((sx) =>
            ([-1, 1] as const).map((sz) => (
              <Sphere
                key={`${sx}:${sz}`}
                position={[sx * 0.105, 0.078, sz * 0.085]}
                radius={0.022}
                scale={[1, 1.4, 1]}
                segments={8}
                color="#d8b45c"
                finish="fabric"
              />
            )),
          )
        : null}
    </group>
  );
}

/**
 * Cinderella, as a dressing of the shared figure.
 *
 * The gown is a skirt cone over the rig rather than a body of its own, so the
 * leg underneath can still swing out for the fitting — which is the one moment
 * the whole locus turns on.
 */
function Cinderella({
  color,
  active,
  detail,
  rig,
}: {
  color: string;
  active: boolean;
  detail: CharacterDetail;
  rig?: CharacterRig;
}) {
  const fine = detail === 'high';
  return (
    <Character
      grounded="#6d4b5f"
      scale={0.75}
      detail={detail}
      rig={rig}
      skin="#efc5a5"
      coat="#8fc9f2"
      sleeves="#a8d7f6"
      trousers="#d9eaf7"
      shoes="#e7eef6"
      hair="#f1d45d"
      eye="#5d86a8"
      tailored={false}
      leftHand={rig ? undefined : [-0.24, 0.42, 0.1]}
      rightHand={rig ? undefined : [0.3, 0.44, 0.14]}
    >
      {/* Gown: bell skirt, hem ruffle, sash. It stops above the ankle so the
          foot is readable when she offers it. */}
      <MeshCone
        position={[0, 0.27, 0]}
        radius={0.2}
        height={0.3}
        color="#79b9ec"
        emissive={color}
        emissiveIntensity={active ? 0.16 : 0.03}
      />
      <SegmentedRing
        position={[0, 0.125, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        radius={0.196}
        tube={0.016}
        color="#a8d7f6"
        finish="fabric"
      />
      <Cylinder
        position={[0, SKELETON.waist - 0.03, 0]}
        radiusTop={0.098}
        radiusBottom={0.106}
        height={0.042}
        segments={14}
        color="#dceffb"
        finish="fabric"
      />
      {fine ? (
        <>
          <SegmentedRing
            position={[0, 0.23, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            radius={0.145}
            tube={0.013}
            color="#a8d7f6"
            finish="fabric"
          />
          {/* Choker and tiara — the two things that say ball, not scullery. */}
          <Cylinder
            position={[0, SKELETON.neck - 0.03, 0]}
            radiusTop={0.052}
            radiusBottom={0.054}
            height={0.022}
            segments={12}
            color="#e9f4fb"
            finish="fabric"
          />
          <Sphere
            position={[0, SKELETON.neck - 0.03, 0.05]}
            radius={0.014}
            segments={8}
            color={color}
            finish="ceramic"
            {...glow(color, active)}
          />
        </>
      ) : null}
      <Sphere
        position={[0, SKELETON.head + 0.1, -0.05]}
        radius={0.075}
        scale={[0.9, 0.9, 0.9]}
        segments={12}
        color="#f1d45d"
        finish="fabric"
      />
      <SegmentedRing
        position={[0, SKELETON.head + 0.09, 0.012]}
        rotation={[0.24, 0, 0]}
        radius={0.098}
        tube={0.008}
        color={PALETTE.brass}
      />
      {[-1, 0, 1].map((slot) => (
        <Sphere
          key={slot}
          position={[
            slot * 0.05,
            SKELETON.head + 0.114 - Math.abs(slot) * 0.012,
            0.062 - Math.abs(slot) * 0.012,
          ]}
          radius={slot === 0 ? 0.018 : 0.013}
          segments={8}
          color={color}
          finish="ceramic"
          {...glow(color, active, 1.1)}
        />
      ))}
    </Character>
  );
}

export function SortThenSolveCrossover({ color, active, detail }: AnchorProps) {
  const shoeRefs = useRef<Array<THREE.Group | null>>([]);
  const slipper = useRef<THREE.Group>(null);
  const rig = useCharacterRig();
  const hi = detail === 'high';
  const shoes = [
    {
      start: [-0.09, 0.08, 0.1] as Vec3,
      rotation: [0.1, 0.8, 0.45] as Vec3,
      scale: 0.42,
      color: '#d14f4f',
    },
    {
      start: [0.02, 0.16, -0.07] as Vec3,
      rotation: [0.2, -0.4, -0.5] as Vec3,
      scale: 0.46,
      color: '#6fa456',
    },
    {
      start: [-0.02, 0.25, 0.02] as Vec3,
      rotation: [-0.2, 0.2, 1.2] as Vec3,
      scale: 0.5,
      color: '#be7cc7',
    },
    {
      start: [0.11, 0.1, 0.08] as Vec3,
      rotation: [0, -0.8, 0.7] as Vec3,
      scale: 0.54,
      color: '#d5943e',
    },
    {
      start: [-0.12, 0.19, -0.09] as Vec3,
      rotation: [0.3, 0.45, -0.9] as Vec3,
      scale: 0.58,
      color: '#4d85b9',
    },
    {
      start: [0.08, 0.28, -0.02] as Vec3,
      rotation: [-0.1, -0.2, 0.3] as Vec3,
      scale: 0.62,
      color: '#915c49',
    },
    {
      start: [0.14, 0.2, 0.11] as Vec3,
      rotation: [0.1, 0.65, -0.25] as Vec3,
      scale: 0.66,
      color: '#6d5aa7',
    },
  ].slice(0, hi ? 7 : 5);

  // Where the fitted slipper ends up: her right foot, swung forward.
  const foot: Vec3 = [-0.33, 0.15, 0.1];

  useActiveFrame(active, (state) => {
    const time = active ? state.clock.elapsedTime : 0;
    const cycle = active ? (time * 0.15) % 1 : 0;
    const reset = THREE.MathUtils.smoothstep(cycle, 0.92, 1);
    shoeRefs.current.forEach((shoe, index) => {
      if (!shoe) return;
      const data = shoes[index];
      if (!data) return;
      const target: Vec3 = [0.05 + index * (0.42 / Math.max(1, shoes.length - 1)), 0.09, 0.1];
      const sorted =
        THREE.MathUtils.smoothstep(cycle, 0.05 + index * 0.06, 0.23 + index * 0.06) * (1 - reset);
      shoe.position.set(
        THREE.MathUtils.lerp(data.start[0], target[0], sorted),
        THREE.MathUtils.lerp(data.start[1], target[1], sorted) + Math.sin(sorted * Math.PI) * 0.12,
        THREE.MathUtils.lerp(data.start[2], target[2], sorted),
      );
      shoe.rotation.set(
        THREE.MathUtils.lerp(data.rotation[0], 0, sorted),
        THREE.MathUtils.lerp(data.rotation[1], 0, sorted),
        THREE.MathUtils.lerp(data.rotation[2], 0, sorted),
      );
    });
    // Pay the sort once (0 → 0.72), then the fit is a single quick move.
    const fit = THREE.MathUtils.smoothstep(cycle, 0.74, 0.86) * (1 - reset);
    if (slipper.current) {
      slipper.current.position.x = THREE.MathUtils.lerp(0.42, foot[0], fit);
      slipper.current.position.y =
        THREE.MathUtils.lerp(0.24, foot[1], fit) + Math.sin(fit * Math.PI) * 0.22;
      slipper.current.position.z = THREE.MathUtils.lerp(0.15, foot[2], fit);
      slipper.current.rotation.z = THREE.MathUtils.lerp(-0.5, 0.02, fit);
      slipper.current.rotation.y = fit * 0.5;
    }

    // She watches the pile order itself, then offers the foot. The leg swings
    // out from under the hem for exactly as long as the fitting lasts.
    const watching =
      THREE.MathUtils.smoothstep(cycle, 0.02, 0.4) - THREE.MathUtils.smoothstep(cycle, 0.55, 0.72);
    poseCharacter(rig, { time, stride: 0, turn: 0.42 * watching + 0.1, nod: 0.1 + fit * 0.34 });
    if (rig.rightLeg.current) rig.rightLeg.current.rotation.x = -fit * 0.62;
    if (rig.rightShin.current) rig.rightShin.current.rotation.x = fit * 0.2;
    // Hands held in front of the skirt, not lost inside it.
    if (rig.rightArm.current) {
      rig.rightArm.current.rotation.x = -0.5 - fit * 0.55;
      rig.rightArm.current.rotation.z = 0.3 + fit * 0.24;
    }
    if (rig.rightForearm.current) rig.rightForearm.current.rotation.x = -0.95 + fit * 0.45;
    if (rig.leftArm.current) {
      rig.leftArm.current.rotation.x = -0.5;
      rig.leftArm.current.rotation.z = -0.3 - fit * 0.2;
    }
    if (rig.leftForearm.current) rig.leftForearm.current.rotation.x = -0.95;
  });

  return (
    <group>
      <SoftBox
        size={[1.25, 0.07, 0.55]}
        radius={0.025}
        position={[0, 0.035, 0]}
        color="#6d4b5f"
        finish="fabric"
      />
      <group position={[-0.42, 0.06, -0.02]} rotation={[0, 0.24, 0]}>
        <Cinderella color={color} active={active} detail={detail} rig={rig} />
      </group>
      {shoes.map((shoe, index) => (
        <group
          key={shoe.color}
          ref={(node) => {
            shoeRefs.current[index] = node;
          }}
          position={shoe.start}
          rotation={shoe.rotation}
        >
          <Shoe position={[0, 0, 0]} scale={shoe.scale} color={shoe.color} detail={detail} />
        </group>
      ))}
      {/* The slipper waits on its cushion until the sort has paid for itself. */}
      <group position={[0.42, 0.07, 0.15]}>
        <Cushion color={color} active={active} detail={detail} />
      </group>
      <group ref={slipper} position={[0.42, 0.24, 0.15]} rotation={[0, 0, -0.5]}>
        <Shoe position={[0, 0, 0]} scale={0.8} color={color} glass detail={detail} />
      </group>
      <Box
        size={[0.56, 0.018, 0.025]}
        position={[0.24, 0.075, 0.2]}
        color={color}
        finish="ceramic"
        {...glow(color, active)}
      />
    </group>
  );
}
