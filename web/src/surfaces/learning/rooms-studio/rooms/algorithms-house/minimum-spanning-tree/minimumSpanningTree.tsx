/**
 * Spider-Man — minimum spanning tree.
 *
 * Every skyscraper is connected with the fewest glowing web lines.
 */

import { useRef, type RefObject } from 'react';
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
import {
  Link,
  Stage,
  reachFor,
  toFigureSpace,
} from '@linearbits/rooms-3d/shared/crossoverPrimitives';

/** Bends a pair of legs into a crouch and drops the hips so the feet stay down. */
function crouch(rig: CharacterRig, amount: number): void {
  const thigh = SKELETON.hip - SKELETON.knee;
  const shin = SKELETON.knee - SKELETON.ankle;
  const hipAngle = -0.95 * amount;
  const kneeAngle = 1.7 * amount;
  if (rig.leftLeg.current) rig.leftLeg.current.rotation.set(hipAngle, 0, -0.12 * amount);
  if (rig.rightLeg.current) rig.rightLeg.current.rotation.set(hipAngle, 0, 0.12 * amount);
  if (rig.leftShin.current) rig.leftShin.current.rotation.x = kneeAngle;
  if (rig.rightShin.current) rig.rightShin.current.rotation.x = kneeAngle;
  if (rig.root.current) {
    // Folding the leg shortens it; without this the figure hovers.
    const drop = thigh * (1 - Math.cos(hipAngle)) + shin * (1 - Math.cos(hipAngle + kneeAngle));
    rig.root.current.position.y = -drop;
  }
}

function Skyscraper({
  x,
  width,
  z,
  height,
  index,
  fine,
}: {
  x: number;
  width: number;
  z: number;
  height: number;
  index: number;
  fine: boolean;
}) {
  const buildingColor = index % 2 ? '#59686d' : '#777d7b';
  const windowColor = index % 2 ? '#ffd477' : '#8cecff';
  const bands = fine ? [0.24, 0.43, 0.62, 0.81] : [0.36, 0.68];
  return (
    <group>
      <SoftBox
        size={[width, height, width * 0.72]}
        radius={0.018}
        position={[x, 0.09 + height / 2, z]}
        color={buildingColor}
        finish="stone"
      />
      <Box
        size={[width * 0.72, 0.035, width * 0.52]}
        position={[x, 0.108 + height, z]}
        color={PALETTE.steel}
        finish="iron"
      />
      {index === 0 || index === 4 ? (
        <SoftBox
          size={[width * 0.5, 0.075, width * 0.42]}
          radius={0.018}
          position={[x, 0.153 + height, z]}
          color={shade(buildingColor, 0.12)}
          finish="stone"
        />
      ) : null}
      {index === 2 ? (
        <Sphere
          position={[x, 0.15 + height, z]}
          radius={width * 0.28}
          scale={[1, 0.48, 1]}
          color={PALETTE.brassDark}
          finish="brass"
        />
      ) : null}
      {index === 1 || index === 3 ? (
        <Cylinder
          position={[x, 0.16 + height, z]}
          radiusTop={0.012}
          radiusBottom={0.018}
          height={0.12}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
        />
      ) : null}
      {fine ? (
        <>
          {/* A setback partway up and a lit entrance, so the block has a scale. */}
          <SoftBox
            size={[width * 1.14, 0.026, width * 0.86]}
            radius={0.01}
            position={[x, 0.09 + height * 0.52, z]}
            color={shade(buildingColor, -0.16)}
            finish="stone"
          />
          <Box
            size={[width * 0.34, 0.07, 0.014]}
            position={[x, 0.125, z + width * 0.37]}
            color={PALETTE.lampWarm}
            finish="glass"
            emissive={PALETTE.lampWarm}
            emissiveIntensity={0.5}
          />
        </>
      ) : null}
      {bands.map((ratio) => (
        <group key={ratio}>
          <Box
            size={[width * 0.7, 0.034, 0.016]}
            position={[x, 0.09 + height * ratio, z - width * 0.37]}
            color={windowColor}
            finish="glass"
            emissive={windowColor}
            emissiveIntensity={0.42}
          />
          {fine ? (
            <>
              <Box
                size={[width * 0.7, 0.034, 0.016]}
                position={[x, 0.09 + height * ratio, z + width * 0.37]}
                color={windowColor}
                finish="glass"
                emissive={windowColor}
                emissiveIntensity={0.3}
              />
              <Box
                size={[0.016, 0.034, width * 0.42]}
                position={[x + width * 0.51, 0.09 + height * ratio, z]}
                color={windowColor}
                finish="glass"
                emissive={windowColor}
                emissiveIntensity={0.3}
              />
              <Box
                size={[0.016, 0.034, width * 0.42]}
                position={[x - width * 0.51, 0.09 + height * ratio, z]}
                color={windowColor}
                finish="glass"
                emissive={windowColor}
                emissiveIntensity={0.3}
              />
            </>
          ) : null}
        </group>
      ))}
    </group>
  );
}

const SPIDER_RED = '#d32f2f';

function SpiderMan({
  detail,
  rig,
  strand,
  color,
  active,
}: {
  detail: CharacterDetail;
  rig: CharacterRig;
  strand: RefObject<THREE.Group | null>;
  color: string;
  active: boolean;
}) {
  const fine = detail === 'high';
  return (
    <Character
      scale={0.52}
      detail={detail}
      rig={rig}
      skin={SPIDER_RED}
      coat={SPIDER_RED}
      trousers="#1f4e9b"
      shoes="#b02626"
      hair={null}
      eye="#101820"
      tailored={false}
      rightHold={
        /* The strand leaves the shooter and runs on down the arm's own axis, so
           it stays attached however the shoulder is aimed. */
        <group ref={strand}>
          <Cylinder
            position={[0, -0.5, 0]}
            radiusTop={0.012}
            radiusBottom={0.012}
            height={1}
            segments={6}
            color="#e8fbff"
            finish="fabric"
            emissive={color}
            emissiveIntensity={active ? 1.35 : 0.42}
          />
        </group>
      }
    >
      {/* Mask lenses, black-rimmed, sitting over the brow of the skull. */}
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <SoftBox
            size={[0.085, 0.075, 0.016]}
            radius={0.026}
            position={[side * 0.048, SKELETON.head + 0.028, 0.1]}
            rotation={[0, 0, side * 0.26]}
            color="#f7fbff"
            finish="glass"
            emissive={color}
            emissiveIntensity={active ? 0.35 : 0.08}
          />
          {fine ? (
            <SoftBox
              size={[0.099, 0.089, 0.012]}
              radius={0.03}
              position={[side * 0.048, SKELETON.head + 0.028, 0.094]}
              rotation={[0, 0, side * 0.26]}
              color="#151719"
              finish="iron"
            />
          ) : null}
        </group>
      ))}
      {/* Spider on the chest, and the blue flanks of the suit. */}
      <Sphere
        position={[0, SKELETON.chest + 0.01, 0.076]}
        radius={0.026}
        scale={[0.7, 1.3, 0.45]}
        segments={9}
        color="#151719"
        finish="iron"
      />
      {([-1, 1] as const).map((side) => (
        <SoftBox
          key={side}
          size={[0.045, 0.17, 0.1]}
          radius={0.02}
          position={[side * 0.108, SKELETON.chest, 0.01]}
          color="#1f4e9b"
          finish="fabric"
        />
      ))}
      {fine ? (
        <>
          {/* Web lines: a few thin ribs over the torso and mask, no more. */}
          {[-1, 1].flatMap((side) =>
            [0.42, 0.47, 0.52].map((y, index) => (
              <Box
                key={`${side}-${y}`}
                size={[0.11, 0.007, 0.007]}
                position={[side * 0.055, y, 0.072]}
                rotation={[0, 0, side * (index - 1) * 0.35]}
                color="#151719"
                finish="iron"
                castShadow={false}
              />
            )),
          )}
          {[0, 1, 2].map((index) => (
            <Box
              key={index}
              size={[0.19, 0.006, 0.006]}
              position={[0, SKELETON.head - 0.032 + index * 0.05, 0.098]}
              color="#151719"
              finish="iron"
              castShadow={false}
            />
          ))}
          {/* Web-shooter cuffs. */}
          {([-1, 1] as const).map((side) => (
            <Cylinder
              key={side}
              position={[side * 0.135, SKELETON.wrist + 0.02, 0]}
              radiusTop={0.04}
              radiusBottom={0.04}
              height={0.03}
              segments={9}
              color="#151719"
              finish="iron"
            />
          ))}
        </>
      ) : null}
    </Character>
  );
}

export function SpiderManMstAnchor({ color, active, detail }: AnchorProps) {
  const strand = useRef<THREE.Group>(null);
  const webs = useRef<(THREE.Group | null)[]>([]);
  const rig = useCharacterRig();
  const fine = detail === 'high';

  const towers = [
    [-0.44, 0.22, 0.1, 0.32],
    [-0.23, 0.25, 0.13, 0.48],
    [0, 0.2, 0.08, 0.38],
    [0.23, 0.26, 0.13, 0.56],
    [0.44, 0.22, 0.1, 0.36],
  ] as const;
  const tops = towers.map(
    ([x, , z, height], index) =>
      [
        x,
        0.14 + height + (index === 1 || index === 3 ? 0.12 : index === 2 ? 0.06 : 0.04),
        z,
      ] as Vec3,
  );
  const edges = [
    [2, 0],
    [2, 1],
    [2, 3],
    [3, 4],
  ] as const;

  // He perches on the middle tower and shoots at the tallest one beside it.
  const perch: Vec3 = [tops[2]![0], tops[2]![1] - 0.02, tops[2]![2]];
  const spiderScale = 0.52;
  const aimTarget = toFigureSpace(tops[3]!, perch, 0, spiderScale);

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    // The crouch is a real crouch: hips, knees and a forward lean, not a hover.
    const coil = active ? 0.55 + Math.sin(time * 3) * 0.12 : 0.55;
    poseCharacter(rig, { time, stride: 0, blink: false, nod: 0.16 });
    crouch(rig, coil);
    // A shallow lean only: the strand is aimed in the figure's own space, so a
    // big body tilt would swing the web off the tower it is supposed to reach.
    if (rig.root.current) rig.root.current.rotation.x = 0.14;
    reachFor(rig.rightArm, rig.rightForearm, 1, aimTarget, 0);
    if (rig.leftArm.current) rig.leftArm.current.rotation.set(0.9, 0, -0.5);
    if (rig.leftForearm.current) rig.leftForearm.current.rotation.x = -0.7;
    if (strand.current) {
      // The strand is grown, not slid: an MST edge is chosen and then added.
      const shot = active ? THREE.MathUtils.smoothstep((time * 1.25) % 5, 0.2, 1.2) : 1;
      const span = Math.hypot(aimTarget[0], aimTarget[1] - SKELETON.shoulder, aimTarget[2]) - 0.24;
      strand.current.scale.set(1, Math.max(0.001, span * shot), 1);
    }
    webs.current.forEach((web, index) => {
      if (web) web.visible = !active || (time * 1.25) % 5 > index * 0.7;
    });
  });

  return (
    <group>
      <Stage color={color}>
        {towers.map(([x, width, z, height], index) => (
          <Skyscraper key={x} x={x} width={width} z={z} height={height} index={index} fine={fine} />
        ))}
        {tops.map((top, index) => (
          <Sphere
            key={index}
            position={top}
            radius={0.035}
            color={color}
            finish="ceramic"
            emissive={color}
            emissiveIntensity={active ? 1 : 0.3}
          />
        ))}
        {edges.map(([fromIndex, toIndex], index) => (
          <group
            key={index}
            ref={(node) => {
              webs.current[index] = node;
            }}
          >
            <Link
              from={tops[fromIndex]!}
              to={tops[toIndex]!}
              radius={0.014}
              color="#e8fbff"
              finish="fabric"
              emissive={color}
              emissiveIntensity={active ? 1.35 : 0.42}
            />
          </group>
        ))}
        <group position={perch}>
          <SpiderMan detail={detail} rig={rig} strand={strand} color={color} active={active} />
        </group>
      </Stage>
    </group>
  );
}
