/**
 * Bob Ross — graph coloring.
 *
 * Every neighbouring region is painted a different colour.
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
import {
  Cone,
  Link,
  Ring,
  SHOULDER_HALF,
  Stage,
  reachFor,
  toFigureSpace,
} from '@linearbits/rooms-3d/shared/crossoverPrimitives';

const REGION_COLORS = ['#ef5350', '#42a5f5', '#fdd835', '#66bb6a', '#ab47bc', '#ff8a65'];

/**
 * The easel, the canvas and where the painter stands.
 *
 * Held together because they are one measurement: the canvas is sized and
 * placed so a 0.7-scale figure standing at `PAINTER_AT` can sweep the whole of
 * it. Move one of these and the brush stops touching the picture.
 */
const CANVAS_REGIONS = [
  [-0.13, 0.6, 0.14, 0.13],
  [0, 0.61, 0.13, 0.12],
  [0.13, 0.59, 0.12, 0.13],
  [-0.1, 0.44, 0.13, 0.14],
  [0.03, 0.45, 0.13, 0.13],
  [0.15, 0.43, 0.11, 0.12],
] as const;

const EASEL_AT: Vec3 = [-0.1, 0, -0.06];

const PAINTER_AT: Vec3 = [0.24, 0.08, 0.08];

const PAINTER_TURN = -1.96;

const PAINTER_SCALE = 0.7;

function BobRoss({ detail, rig }: { detail: CharacterDetail; rig: CharacterRig }) {
  const fine = detail === 'high';
  return (
    <Character
      scale={PAINTER_SCALE}
      detail={detail}
      rig={rig}
      skin="#d8a071"
      coat="#79a9d8"
      trousers="#536476"
      shoes="#3b3128"
      hair="#3a2419"
      eye="#4b6f8f"
      tailored={false}
      leftHold={
        /* Palette: board, thumb hole, five blobs and a knife. */
        <group position={[0.02, -0.06, 0.03]} rotation={[1.15, 0, 0.2]}>
          <SoftBox
            size={[0.25, 0.03, 0.19]}
            radius={0.02}
            color={PALETTE.oakPale}
            finish="timber"
          />
          <Cylinder
            position={[-0.06, 0, 0.03]}
            radiusTop={0.026}
            radiusBottom={0.026}
            height={0.04}
            segments={10}
            color={PALETTE.ebony}
            finish="timber"
          />
          {REGION_COLORS.slice(0, fine ? 5 : 3).map((blob, index) => (
            <Sphere
              key={blob}
              position={[-0.06 + index * 0.055, 0.022, -0.05]}
              radius={0.019}
              scale={[1, 0.55, 1]}
              segments={9}
              color={blob}
              finish="ceramic"
            />
          ))}
          {fine ? (
            <Box
              size={[0.12, 0.008, 0.016]}
              position={[0.06, 0.026, 0.05]}
              rotation={[0, 0.3, 0]}
              color={PALETTE.steel}
              finish="iron"
            />
          ) : null}
        </group>
      }
      rightHold={
        /* Brush: handle, ferrule, bristles — pointing on down the arm. */
        <group>
          <Cylinder
            position={[0, -0.11, 0]}
            radiusTop={0.011}
            radiusBottom={0.013}
            height={0.22}
            segments={8}
            color={PALETTE.oak}
            finish="timber"
          />
          <Cylinder
            position={[0, -0.235, 0]}
            radiusTop={0.014}
            radiusBottom={0.014}
            height={0.04}
            segments={8}
            color={PALETTE.steel}
            finish="iron"
          />
          <Cone
            position={[0, -0.29, 0]}
            rotation={[Math.PI, 0, 0]}
            radius={0.017}
            height={0.07}
            segments={7}
            color="#2f2a24"
            finish="fabric"
          />
        </group>
      }
    >
      {/* The beard and the afro are the whole silhouette; the hair prop gives
          the mass, these give the jaw and the sides. */}
      <Sphere
        position={[0, SKELETON.head - 0.05, 0.055]}
        radius={0.098}
        scale={[0.95, 0.85, 0.85]}
        segments={12}
        color="#4b3226"
        finish="fabric"
      />
      <SoftBox
        size={[0.09, 0.026, 0.03]}
        radius={0.012}
        position={[0, SKELETON.head - 0.022, 0.098]}
        color="#4b3226"
        finish="fabric"
      />
      {fine ? (
        <>
          {([-1, 1] as const).map((side) => (
            <Sphere
              key={side}
              position={[side * 0.125, SKELETON.head + 0.03, -0.01]}
              radius={0.075}
              segments={11}
              color="#3a2419"
              finish="fabric"
            />
          ))}
          <Sphere
            position={[0, SKELETON.head + 0.115, -0.012]}
            radius={0.09}
            scale={[1, 0.75, 0.95]}
            segments={12}
            color="#3a2419"
            finish="fabric"
          />
          <Box
            size={[0.07, 0.075, 0.02]}
            position={[-0.07, SKELETON.chest + 0.01, 0.076]}
            color={shade('#79a9d8', -0.16)}
            finish="fabric"
          />
          <Box
            size={[0.02, 0.09, 0.02]}
            position={[0, SKELETON.chest + 0.03, 0.078]}
            color={shade('#79a9d8', -0.24)}
            finish="fabric"
          />
        </>
      ) : null}
    </Character>
  );
}

export function BobRossGraphColoringAnchor({ color, active, detail }: AnchorProps) {
  const paintedRegions = useRef<(THREE.Group | null)[]>([]);
  const rig = useCharacterRig();
  const fine = detail === 'high';

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const count = fine ? CANVAS_REGIONS.length : 4;
    const phase = active ? (time * 0.82) % (count + 1.6) : count + 1;
    paintedRegions.current.forEach((region, index) => {
      if (region) region.visible = !active || phase >= index + 0.55;
    });

    const current = active ? Math.min(count - 1, Math.max(0, Math.floor(phase))) : count - 1;
    const next = Math.min(count - 1, current + 1);
    const blend = active ? THREE.MathUtils.smoothstep(phase - current, 0, 1) : 0;
    const target: Vec3 = [
      EASEL_AT[0] +
        THREE.MathUtils.lerp(CANVAS_REGIONS[current]![0], CANVAS_REGIONS[next]![0], blend),
      THREE.MathUtils.lerp(CANVAS_REGIONS[current]![1], CANVAS_REGIONS[next]![1], blend),
      EASEL_AT[2] + 0.12,
    ];
    const local = toFigureSpace(target, PAINTER_AT, PAINTER_TURN, PAINTER_SCALE);

    // He glances back at the palette between strokes — a colouring pass has to
    // check what the neighbours already wear before it commits.
    const glance = active ? Math.max(0, Math.sin(time * 1.64)) : 0;
    poseCharacter(rig, { time, stride: 0, turn: -0.28 * glance, nod: 0.1 + glance * 0.18 });

    // The stroke: the shoulder aims at the region and the wrist scrubs across
    // it. The elbow closes on the near corners of the canvas and opens on the
    // far ones, which is how the tip stays on the picture from one stance.
    const scrub = active ? Math.sin(time * 6.2) * 0.08 : 0;
    const span = Math.hypot(local[0] - SHOULDER_HALF, local[1] - SKELETON.shoulder, local[2]);
    const fold = THREE.MathUtils.clamp(1.5 - span * 2.1, 0, 1.15);
    reachFor(
      rig.rightArm,
      rig.rightForearm,
      1,
      [local[0], local[1] + scrub, local[2]],
      fold + scrub,
    );
    if (rig.leftArm.current) rig.leftArm.current.rotation.set(-0.55, 0, -0.5 + glance * 0.18);
    if (rig.leftForearm.current) rig.leftForearm.current.rotation.x = -1.15;
  });

  return (
    <Stage color={color}>
      <group position={EASEL_AT}>
        {/* Easel: three splayed legs on feet, a mast, a tray and two clamps. */}
        <Link
          from={[-0.24, 0.09, 0.07]}
          to={[-0.18, 0.36, 0]}
          radius={0.022}
          color={PALETTE.walnutDark}
          finish="timber"
        />
        <Link
          from={[0.24, 0.09, 0.07]}
          to={[0.18, 0.36, 0]}
          radius={0.022}
          color={PALETTE.walnutDark}
          finish="timber"
        />
        <Link
          from={[0, 0.08, -0.16]}
          to={[0, 0.42, -0.01]}
          radius={0.021}
          color={PALETTE.walnutDark}
          finish="timber"
        />
        <Link
          from={[-0.18, 0.34, 0.01]}
          to={[0.18, 0.34, 0.01]}
          radius={0.015}
          color={shade(PALETTE.walnutDark, 0.1)}
          finish="timber"
        />
        <Cylinder
          position={[0, 0.47, -0.008]}
          radiusTop={0.019}
          radiusBottom={0.022}
          height={0.44}
          segments={8}
          color={PALETTE.walnutDark}
          finish="timber"
        />
        <SoftBox
          size={[0.48, 0.4, 0.05]}
          radius={0.024}
          position={[0, 0.52, 0.028]}
          color={PALETTE.linen}
          finish="fabric"
        />
        <Box
          size={[0.52, 0.028, 0.075]}
          position={[0, 0.735, 0.03]}
          color={PALETTE.brass}
          finish="brass"
        />
        <Box
          size={[0.52, 0.028, 0.075]}
          position={[0, 0.305, 0.03]}
          color={PALETTE.brass}
          finish="brass"
        />
        {fine ? (
          <>
            <Box
              size={[0.46, 0.02, 0.11]}
              position={[0, 0.26, 0.07]}
              color={PALETTE.oak}
              finish="timber"
            />
            {[0, 1, 2].map((index) => (
              <Cylinder
                key={index}
                position={[-0.13 + index * 0.12, 0.285, 0.085]}
                rotation={[0, 0, Math.PI / 2]}
                radiusTop={0.013}
                radiusBottom={0.013}
                height={0.07}
                segments={8}
                color={REGION_COLORS[index]!}
                finish="ceramic"
              />
            ))}
            {([-1, 1] as const).map((side) => (
              <Sphere
                key={side}
                position={[side * 0.24, 0.09, 0.07]}
                radius={0.026}
                scale={[1, 0.5, 1]}
                segments={8}
                color={PALETTE.ebony}
                finish="timber"
              />
            ))}
            <Sphere
              position={[0, 0.085, -0.16]}
              radius={0.026}
              scale={[1, 0.5, 1]}
              segments={8}
              color={PALETTE.ebony}
              finish="timber"
            />
          </>
        ) : null}

        {CANVAS_REGIONS.slice(0, fine ? 6 : 4).map(([x, y, width, height], index) => (
          <group key={`${x}-${y}`}>
            <SoftBox
              size={[width, height, 0.025]}
              radius={0.03}
              position={[x, y, 0.05]}
              color={shade(PALETTE.linen, -0.12)}
              finish="fabric"
            />
            <group
              ref={(node) => {
                paintedRegions.current[index] = node;
              }}
            >
              <SoftBox
                size={[width, height, 0.029]}
                radius={0.03}
                position={[x, y, 0.055]}
                color={REGION_COLORS[index]!}
                finish="ceramic"
              />
            </group>
            {fine ? (
              <Ring
                position={[x, y, 0.068]}
                radius={Math.min(width, height) * 0.3}
                tube={0.006}
                color={PALETTE.trim}
                finish="paintedTrim"
              />
            ) : null}
          </group>
        ))}
        {fine ? (
          <>
            {/* The adjacency the colouring has to respect, drawn on the canvas. */}
            <Link
              from={[-0.13, 0.6, 0.072]}
              to={[0, 0.61, 0.072]}
              radius={0.007}
              color={PALETTE.ebony}
            />
            <Link
              from={[0, 0.61, 0.072]}
              to={[0.13, 0.59, 0.072]}
              radius={0.007}
              color={PALETTE.ebony}
            />
            <Link
              from={[-0.13, 0.6, 0.072]}
              to={[-0.1, 0.44, 0.072]}
              radius={0.007}
              color={PALETTE.ebony}
            />
            <Link
              from={[0, 0.61, 0.072]}
              to={[0.03, 0.45, 0.072]}
              radius={0.007}
              color={PALETTE.ebony}
            />
            <Link
              from={[0.13, 0.59, 0.072]}
              to={[0.15, 0.43, 0.072]}
              radius={0.007}
              color={PALETTE.ebony}
            />
          </>
        ) : null}
      </group>
      <group position={PAINTER_AT} rotation={[0, PAINTER_TURN, 0]}>
        <BobRoss detail={detail} rig={rig} />
      </group>
    </Stage>
  );
}
