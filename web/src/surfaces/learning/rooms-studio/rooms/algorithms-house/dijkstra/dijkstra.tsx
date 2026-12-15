/**
 * Mario — Dijkstra.
 *
 * The cheapest glowing road toward Princess Peach is the one taken.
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
import { Coin, Cone, Link, Stage } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

/** A white glove that wraps the rig's own hand, cuff and all. */
function Glove({ side }: { side: 1 | -1 }) {
  return (
    <group>
      <SoftBox
        size={[0.066, 0.088, 0.052]}
        radius={0.02}
        position={[0, -0.012, 0]}
        color="#f6f2e8"
        finish="fabric"
      />
      <SoftBox
        size={[0.03, 0.05, 0.032]}
        radius={0.012}
        position={[side * 0.034, 0.012, 0.014]}
        rotation={[0, 0, side * -0.5]}
        color="#f6f2e8"
        finish="fabric"
      />
      <Cylinder
        position={[0, 0.042, 0]}
        radiusTop={0.042}
        radiusBottom={0.042}
        height={0.028}
        segments={10}
        color="#e6e0d2"
        finish="fabric"
      />
    </group>
  );
}

function Mario({ detail, rig }: { detail: CharacterDetail; rig: CharacterRig }) {
  const fine = detail === 'high';
  return (
    <Character
      scale={0.5}
      detail={detail}
      rig={rig}
      skin="#e5a06f"
      coat="#d62f2f"
      trousers="#2360a8"
      shoes="#6b3a1d"
      hair="#5a3020"
      eye="#3d5f8f"
      tailored={false}
      leftHold={<Glove side={-1} />}
      rightHold={<Glove side={1} />}
    >
      {/* Cap: brim, band, crown dome and the roundel. */}
      <Cylinder
        position={[0, SKELETON.crown - 0.014, 0]}
        radiusTop={0.126}
        radiusBottom={0.126}
        height={0.03}
        segments={16}
        color="#d62f2f"
        finish="fabric"
      />
      <Box
        size={[0.19, 0.03, 0.11]}
        position={[0, SKELETON.crown - 0.022, 0.12]}
        rotation={[0.14, 0, 0]}
        color="#c22626"
        finish="fabric"
      />
      <Sphere
        position={[0, SKELETON.crown + 0.008, 0]}
        radius={0.128}
        scale={[1, 0.62, 1]}
        segments={14}
        color="#d62f2f"
        finish="fabric"
      />
      {/* The roundel goes on the FRONT of the cap, not the top of it. */}
      <Cylinder
        position={[0, SKELETON.crown + 0.012, 0.108]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.04}
        radiusBottom={0.04}
        height={0.014}
        segments={12}
        color="#f7f2e6"
        finish="fabric"
      />
      {/* Overalls: bib, straps, two brass buttons. */}
      <SoftBox
        size={[0.16, 0.17, 0.03]}
        radius={0.02}
        position={[0, SKELETON.chest - 0.03, 0.072]}
        color="#2360a8"
        finish="fabric"
      />
      {([-1, 1] as const).map((side) => (
        <SoftBox
          key={side}
          size={[0.042, 0.16, 0.022]}
          radius={0.01}
          position={[side * 0.068, SKELETON.shoulder - 0.036, 0.064]}
          rotation={[0, 0, side * 0.13]}
          color="#2360a8"
          finish="fabric"
        />
      ))}
      {([-1, 1] as const).map((side) => (
        <Sphere
          key={side}
          position={[side * 0.055, SKELETON.chest + 0.03, 0.09]}
          radius={0.017}
          scale={[1, 1, 0.5]}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
        />
      ))}
      {fine ? (
        <>
          {/* The moustache, in two lobes, and the sideburns under the cap. */}
          {([-1, 1] as const).map((side) => (
            <SoftBox
              key={side}
              size={[0.062, 0.03, 0.03]}
              radius={0.013}
              position={[side * 0.035, SKELETON.head - 0.055, 0.092]}
              rotation={[0, 0, side * -0.22]}
              color="#4a281b"
              finish="fabric"
            />
          ))}
          {([-1, 1] as const).map((side) => (
            <SoftBox
              key={side}
              size={[0.028, 0.06, 0.04]}
              radius={0.012}
              position={[side * 0.103, SKELETON.head - 0.012, 0.03]}
              color="#5a3020"
              finish="fabric"
            />
          ))}
          <Sphere
            position={[0, SKELETON.head - 0.014, 0.106]}
            radius={0.032}
            scale={[1, 0.9, 0.85]}
            segments={10}
            color={shade('#e5a06f', 0.06)}
            finish="ceramic"
          />
        </>
      ) : null}
    </Character>
  );
}

function Peach({ detail, rig }: { detail: CharacterDetail; rig: CharacterRig }) {
  const fine = detail === 'high';
  return (
    <Character
      scale={0.5}
      detail={detail}
      rig={rig}
      skin="#f0b88f"
      coat="#f08bb5"
      sleeves="#f6f2e8"
      trousers="#f0b88f"
      shoes="#e4619a"
      hair="#f4cf58"
      eye="#4b7fc4"
      tailored={false}
    >
      {/* The gown, hung from the waist so the legs disappear under it. */}
      <Cone
        position={[0, SKELETON.waist - 0.19, 0]}
        radius={0.25}
        height={0.44}
        segments={16}
        color="#f08bb5"
        finish="fabric"
      />
      <Cylinder
        position={[0, SKELETON.waist - 0.4, 0]}
        radiusTop={0.25}
        radiusBottom={0.26}
        height={0.035}
        segments={16}
        color={shade('#f08bb5', -0.14)}
        finish="fabric"
      />
      <SoftBox
        size={[0.2, 0.13, 0.13]}
        radius={0.045}
        position={[0, SKELETON.chest + 0.02, 0]}
        color="#f08bb5"
        finish="fabric"
      />
      {/* Crown: band, three points and a gem. */}
      <Cylinder
        position={[0, SKELETON.crown - 0.01, 0]}
        radiusTop={0.1}
        radiusBottom={0.105}
        height={0.038}
        segments={14}
        color={PALETTE.brass}
        finish="brass"
      />
      {[-0.062, 0, 0.062].map((x) => (
        <Cone
          key={x}
          position={[x, SKELETON.crown + 0.05, 0]}
          radius={0.03}
          height={0.09}
          segments={7}
          color={PALETTE.brass}
          finish="brass"
        />
      ))}
      <Sphere
        position={[0, SKELETON.crown + 0.012, 0.09]}
        radius={0.024}
        segments={9}
        color="#4bb6e8"
        finish="glass"
      />
      {fine ? (
        <>
          <Box
            size={[0.062, 0.02, 0.02]}
            position={[0, SKELETON.chest + 0.06, 0.075]}
            color="#4bb6e8"
            finish="glass"
          />
          {([-1, 1] as const).map((side) => (
            <Sphere
              key={side}
              position={[side * 0.135, SKELETON.head + 0.03, -0.02]}
              radius={0.075}
              scale={[0.7, 1.5, 0.8]}
              segments={11}
              color="#f4cf58"
              finish="fabric"
            />
          ))}
        </>
      ) : null}
    </Character>
  );
}

export function MarioDijkstraAnchor({ color, active, detail }: AnchorProps) {
  const mario = useRef<THREE.Group>(null);
  const cheap = useRef<THREE.Group>(null);
  const coins = useRef<(THREE.Group | null)[]>([]);
  const marioRig = useCharacterRig();
  const peachRig = useCharacterRig();
  const fine = detail === 'high';

  const start: Vec3 = [0, 0.115, 0.35];
  const ends: Vec3[] = [
    [-0.48, 0.115, -0.27],
    [0, 0.115, -0.39],
    [0.48, 0.115, -0.27],
  ];
  const coinRow: Array<{ position: Vec3; radius: number }> = [
    { position: [-0.28, 0.22, -0.34], radius: 0.045 },
    { position: [-0.22, 0.22, -0.23], radius: 0.045 },
    { position: [-0.16, 0.22, -0.12], radius: 0.045 },
    { position: [0.3, 0.22, -0.34], radius: 0.04 },
    { position: [0.275, 0.22, -0.23], radius: 0.04 },
    { position: [0.25, 0.22, -0.12], radius: 0.04 },
    { position: [0.225, 0.22, -0.01], radius: 0.04 },
  ];
  const shown = fine ? coinRow : coinRow.filter((_, index) => index % 3 === 0);

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const travel = active ? (Math.sin(time * 1.4) + 1) * 0.5 : 0;
    const outbound = Math.cos(time * 1.4) >= 0;
    const z = 0.34 - travel * 0.42;
    if (mario.current) {
      mario.current.position.z = z;
      mario.current.rotation.y = active && !outbound ? 0 : Math.PI;
    }
    if (cheap.current) cheap.current.scale.setScalar(active ? 1 + Math.sin(time * 3.5) * 0.08 : 1);
    // Coins spin all the time and pop as he passes: the relaxation step, seen.
    coins.current.forEach((coin, index) => {
      if (!coin) return;
      const near = Math.max(0, 1 - Math.abs((shown[index]?.position[2] ?? 0) - z) * 3.4);
      coin.rotation.y = active ? time * 2.4 + index : 0;
      coin.position.y = active ? near * 0.07 : 0;
    });

    // A full run: legs, arms, the lot. He never slides along the road.
    const speed = active ? Math.abs(Math.cos(time * 1.4)) : 0;
    poseCharacter(marioRig, { time: time * 1.35, stride: speed, nod: 0.08 });
    poseCharacter(peachRig, { time, stride: 0, turn: Math.sin(time * 0.7) * 0.2, phase: 1.4 });
    if (peachRig.leftArm.current) peachRig.leftArm.current.rotation.set(-0.4, 0, -0.55);
    if (peachRig.rightArm.current) peachRig.rightArm.current.rotation.set(-0.4, 0, 0.55);
    if (peachRig.leftForearm.current) peachRig.leftForearm.current.rotation.x = -0.6;
    if (peachRig.rightForearm.current) peachRig.rightForearm.current.rotation.x = -0.6;
  });

  return (
    <Stage color={color}>
      <Link from={start} to={ends[0]!} radius={0.035} color={PALETTE.stone} finish="stone" />
      <group ref={cheap}>
        <Link
          from={start}
          to={ends[1]!}
          radius={0.045}
          color={color}
          finish="ceramic"
          emissive={color}
          emissiveIntensity={active ? 1.05 : 0.22}
        />
      </group>
      <Link from={start} to={ends[2]!} radius={0.035} color={PALETTE.stone} finish="stone" />
      {fine
        ? ends.map((end, index) => (
            <Cylinder
              key={index}
              position={[end[0] * 0.55, 0.13, end[2] * 0.55]}
              radiusTop={0.014}
              radiusBottom={0.02}
              height={0.09}
              segments={8}
              color={PALETTE.brassDark}
              finish="brass"
            />
          ))
        : null}
      {shown.map((coin, index) => (
        <group key={`${coin.position[0]}-${coin.position[2]}`} position={coin.position}>
          <group
            ref={(node) => {
              coins.current[index] = node;
            }}
          >
            <Coin position={[0, 0, 0]} radius={coin.radius} fine={fine} />
          </group>
        </group>
      ))}
      <Coin position={[0, 0.22, -0.09]} radius={0.065} active={active} fine={fine} />
      <group ref={mario} position={[0, 0.09, 0.34]} rotation={[0, Math.PI, 0]}>
        <Mario detail={detail} rig={marioRig} />
      </group>
      <group position={[0, 0.09, -0.42]}>
        <Peach detail={detail} rig={peachRig} />
      </group>
    </Stage>
  );
}
