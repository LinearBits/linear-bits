/**
 * Merge intervals — four abreast on the crossing.
 *
 * Overlapping glowing music tracks merge into one long track.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { shade } from '@linearbits/rooms-3d/shared/materials';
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
import { glow } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

/** Body, soundhole, neck, headstock, tuners — slung across the shoulder. */
function Guitar({ detail }: { detail: CharacterDetail }) {
  return (
    <group position={[0.07, SKELETON.waist - 0.02, 0.1]} rotation={[0.12, 0, -0.32]}>
      <Sphere
        radius={0.088}
        scale={[1.1, 0.78, 0.32]}
        segments={14}
        color="#bd7432"
        finish="polishedTimber"
      />
      <Sphere
        position={[0, 0.055, 0]}
        radius={0.062}
        scale={[1, 0.9, 0.3]}
        segments={12}
        color="#a9622a"
        finish="polishedTimber"
      />
      <Cylinder
        position={[0, 0.02, 0.03]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.024}
        height={0.012}
        segments={12}
        color="#3a2016"
        finish="polishedTimber"
      />
      <Box
        size={[0.036, 0.24, 0.026]}
        position={[0, 0.19, 0.006]}
        color="#6a3a23"
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <>
          <Box
            size={[0.046, 0.06, 0.024]}
            position={[0, 0.33, 0.006]}
            rotation={[0, 0, 0.12]}
            color="#4c2818"
            finish="polishedTimber"
          />
          <Box
            size={[0.024, 0.34, 0.008]}
            position={[0, 0.16, 0.022]}
            color="#d8cdb4"
            finish="brass"
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * One of the four, as a dressing of the shared figure.
 *
 * The suits and the mop-top are the identity; the walk is the rig, so all four
 * share one cycle and differ only by a phase offset.
 */
function Beatle({
  suit,
  trousers,
  shoes,
  hair,
  skin,
  guitar = false,
  detail,
  rig,
}: {
  suit: string;
  trousers: string;
  shoes: string;
  hair: string;
  skin: string;
  guitar?: boolean;
  detail: CharacterDetail;
  rig?: CharacterRig | undefined;
}) {
  const fine = detail === 'high';
  return (
    <Character
      grounded="#2c3340"
      scale={0.58}
      detail={detail}
      rig={rig}
      skin={skin}
      coat={suit}
      sleeves={suit}
      trousers={trousers}
      shoes={shoes}
      hair={hair}
      eye="#54606a"
    >
      {fine ? (
        <>
          {/* Sideburns: the mop-top is half the silhouette, these are the rest. */}
          {([-1, 1] as const).map((side) => (
            <SoftBox
              key={side}
              size={[0.03, 0.07, 0.055]}
              radius={0.014}
              position={[side * 0.104, SKELETON.head - 0.026, 0.004]}
              color={hair}
              finish="fabric"
            />
          ))}
          <SoftBox
            size={[0.05, 0.13, 0.02]}
            radius={0.008}
            position={[0, SKELETON.chest - 0.01, 0.077]}
            color="#f2efe6"
            finish="fabric"
          />
        </>
      ) : null}
      {guitar ? <Guitar detail={detail} /> : null}
    </Character>
  );
}

function MusicNote({
  position,
  color,
  active,
}: {
  position: Vec3;
  color: string;
  active: boolean;
}) {
  return (
    <group position={position}>
      <Sphere
        radius={0.035}
        scale={[1.2, 0.75, 0.6]}
        color={color}
        finish="ceramic"
        {...glow(color, active)}
      />
      <Box
        size={[0.018, 0.18, 0.018]}
        position={[0.035, 0.08, 0]}
        color={color}
        finish="ceramic"
        {...glow(color, active)}
      />
      <Box
        size={[0.09, 0.018, 0.018]}
        position={[0.07, 0.16, 0]}
        rotation={[0, 0, -0.2]}
        color={color}
        finish="ceramic"
        {...glow(color, active)}
      />
    </group>
  );
}

/** A ribbon interval: body, two end caps, and a tick at each bound. */
function Interval({ width, color, active }: { width: number; color: string; active: boolean }) {
  return (
    <group>
      <SoftBox
        size={[width, 0.058, 0.075]}
        radius={0.022}
        color={color}
        finish="ceramic"
        emissive={color}
        emissiveIntensity={active ? 0.5 : 0.07}
      />
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <Cylinder
            position={[(side * width) / 2, 0, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.034}
            height={0.082}
            segments={10}
            color={shade(color, 0.18)}
            finish="ceramic"
          />
          <Box
            size={[0.012, 0.1, 0.014]}
            position={[(side * width) / 2, -0.06, 0]}
            color={shade(color, -0.2)}
            finish="ceramic"
          />
        </group>
      ))}
    </group>
  );
}

export function MergeIntervalsCrossover({ color, active, detail }: AnchorProps) {
  const trackA = useRef<THREE.Group>(null);
  const trackB = useRef<THREE.Group>(null);
  const trackC = useRef<THREE.Group>(null);
  const merged = useRef<THREE.Group>(null);
  const stripes = useRef<Array<THREE.Group | null>>([]);
  const walkers = [useCharacterRig(), useCharacterRig(), useCharacterRig(), useCharacterRig()];
  const hi = detail === 'high';
  const stripeCount = hi ? 9 : 5;
  const stripeGap = 1.3 / stripeCount;

  useActiveFrame(active, (state) => {
    const time = active ? state.clock.elapsedTime : 0;
    const mix = active ? 0.5 - Math.cos(time * 1.25) * 0.5 : 0;
    if (trackA.current) trackA.current.position.y = 0.62 - mix * 0.08;
    if (trackB.current) trackB.current.position.y = 0.72 - mix * 0.18;
    if (trackC.current) trackC.current.position.y = 0.82 - mix * 0.28;
    if (merged.current) merged.current.scale.x = 0.08 + mix * 0.92;

    // The four walk on the spot and the crossing runs beneath them, which is
    // the only loop that never teleports a body across the plinth.
    const travel = active ? time * 0.34 : 0;
    stripes.current.forEach((stripe, index) => {
      if (!stripe) return;
      stripe.position.x = ((((index * stripeGap - travel) % 1.3) + 1.3) % 1.3) - 0.65;
    });
    // Nearly in step, but each a beat behind the one in front.
    walkers.forEach((rig, index) => {
      poseCharacter(rig, {
        time,
        stride: active ? 1 : 0,
        phase: index * 0.36,
        turn: index === 1 ? -0.16 : 0.05,
      });
    });
  });

  return (
    <group>
      <SoftBox
        size={[1.24, 0.07, 0.53]}
        radius={0.025}
        position={[0, 0.035, 0]}
        color="#1d2432"
        finish="paintedTrim"
      />
      {/* Road, kerbs, and the stripes that scroll under the walk. */}
      <Box size={[1.24, 0.02, 0.44]} position={[0, 0.08, 0]} color="#2c3340" finish="stone" />
      {/* Kerbs sit low, or they crop the stripes they are meant to frame. */}
      {([-1, 1] as const).map((side) => (
        <SoftBox
          key={side}
          size={[1.24, 0.032, 0.04]}
          radius={0.006}
          position={[0, 0.086, side * 0.245]}
          color="#7d8590"
          finish="stone"
        />
      ))}
      {Array.from({ length: stripeCount }, (_, index) => (
        <group
          key={index}
          ref={(node) => {
            stripes.current[index] = node;
          }}
          position={[index * stripeGap - 0.65, 0, 0]}
        >
          <Box
            size={[0.09, 0.016, 0.4]}
            position={[0, 0.095, 0]}
            color="#e8e6dd"
            finish="paintedTrim"
            castShadow={false}
          />
        </group>
      ))}

      <group position={[0, 0.1, 0]}>
        <group position={[-0.42, 0, 0.06]} rotation={[0, 0.06, 0]}>
          <Beatle
            detail={detail}
            rig={walkers[0]}
            suit="#efece2"
            trousers="#efece2"
            shoes="#e8e4d8"
            hair="#4a3527"
            skin="#dcb08c"
          />
        </group>
        <group position={[-0.14, 0, -0.02]} rotation={[0, 0.02, 0]}>
          <Beatle
            detail={detail}
            rig={walkers[1]}
            suit="#2b2b30"
            trousers="#2b2b30"
            shoes="#191819"
            hair="#241d1b"
            skin="#d3a17e"
            guitar
          />
        </group>
        <group position={[0.14, 0, 0.05]} rotation={[0, -0.04, 0]}>
          {/* Barefoot, because that is the detail everyone remembers. */}
          <Beatle
            detail={detail}
            rig={walkers[2]}
            suit="#3c4557"
            trousers="#3c4557"
            shoes="#d3a17e"
            hair="#2c2320"
            skin="#d3a17e"
          />
        </group>
        <group position={[0.42, 0, -0.04]} rotation={[0, 0.05, 0]}>
          <Beatle
            detail={detail}
            rig={walkers[3]}
            suit="#5b6f86"
            trousers="#4b5c70"
            shoes="#221d1b"
            hair="#1d1715"
            skin="#c89268"
            guitar
          />
        </group>
      </group>

      <group ref={trackA} position={[-0.16, 0.62, -0.16]}>
        <Interval width={0.66} color="#e65555" active={active} />
      </group>
      <group ref={trackB} position={[0.05, 0.72, -0.16]}>
        <Interval width={0.74} color="#52a9dd" active={active} />
      </group>
      <group ref={trackC} position={[0.18, 0.82, -0.16]}>
        <Interval width={0.6} color="#d3a84a" active={active} />
      </group>
      <group ref={merged} position={[0, 0.52, -0.16]} scale={[0.08, 1, 1]}>
        <SoftBox
          size={[1.02, 0.08, 0.09]}
          radius={0.032}
          color={color}
          finish="ceramic"
          {...glow(color, active, 1.3)}
        />
      </group>
      {hi ? (
        <>
          <MusicNote position={[-0.52, 0.86, 0.12]} color={color} active={active} />
          <MusicNote position={[0.48, 0.92, 0.12]} color={color} active={active} />
        </>
      ) : null}
    </group>
  );
}
