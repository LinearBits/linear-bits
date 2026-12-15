/**
 * Monotonic stack — the Tetris tower.
 *
 * Blocks stack in height order and every wrong block bursts away.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, SoftBox, type Vec3 } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import { type CharacterDetail } from '@linearbits/rooms-3d/shared/character';
import { SparkBurst, glow } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

function TetrisPiece({
  cells,
  color,
  position,
  detail = 'high',
}: {
  cells: ReadonlyArray<readonly [number, number]>;
  color: string;
  position: Vec3;
  detail?: CharacterDetail;
}) {
  return (
    <group position={position}>
      {cells.map(([x, y], index) => (
        <group key={index} position={[x * 0.16, y * 0.16, 0]}>
          <SoftBox size={[0.15, 0.15, 0.15]} radius={0.016} color={color} finish="ceramic" />
          {/* A lit face and a stud, so a block reads as moulded and not painted. */}
          {detail === 'high' ? (
            <>
              <Box
                size={[0.115, 0.115, 0.01]}
                position={[0, 0, 0.075]}
                color={shade(color, 0.22)}
                finish="ceramic"
                castShadow={false}
              />
              <Cylinder
                position={[0, 0, 0.086]}
                rotation={[Math.PI / 2, 0, 0]}
                radiusTop={0.03}
                height={0.012}
                segments={10}
                color={shade(color, -0.18)}
                finish="ceramic"
              />
            </>
          ) : null}
        </group>
      ))}
    </group>
  );
}

export function MonotonicStackCrossover({ color, active, detail }: AnchorProps) {
  const wrong = useRef<THREE.Group>(null);
  const burst = useRef<THREE.Group>(null);
  const hi = detail === 'high';

  useActiveFrame(active, (state) => {
    const time = active ? state.clock.elapsedTime : 0;
    const phase = active ? (time * 0.55) % 1 : 0;
    if (wrong.current) {
      const exit = active ? THREE.MathUtils.smoothstep(phase, 0.5, 0.72) : 0;
      const reentry = active ? THREE.MathUtils.smoothstep(phase, 0.88, 1) : 1;
      const visibleScale =
        !active || phase < 0.5
          ? 1
          : phase < 0.88
            ? Math.max(0.001, 1 - exit)
            : Math.max(0.001, reentry);
      wrong.current.scale.setScalar(visibleScale);
      wrong.current.position.y =
        phase < 0.88 ? 0.65 + exit * 0.22 : THREE.MathUtils.lerp(0.87, 0.65, reentry);
      wrong.current.rotation.z = active ? 0.16 + exit * 3.8 * (1 - reentry) : 0.16;
    }
    if (burst.current) {
      const blast =
        active && phase >= 0.45 && phase <= 0.78 ? Math.sin(((phase - 0.45) / 0.33) * Math.PI) : 0;
      burst.current.scale.setScalar(0.3 + Math.max(0, blast) * 1.3);
    }
  });

  return (
    <group>
      <SoftBox
        size={[1.2, 0.07, 0.5]}
        radius={0.025}
        position={[0, 0.035, 0]}
        color="#151b25"
        finish="paintedTrim"
      />
      {/* The well: a tray, two guide rails, and rungs marking the stack height. */}
      <SoftBox
        size={[1.08, 0.035, 0.28]}
        radius={0.008}
        position={[0, 0.09, -0.06]}
        color="#232c3a"
        finish="paintedTrim"
      />
      <Box
        size={[0.86, 0.02, 0.02]}
        position={[-0.08, 0.11, -0.12]}
        color={color}
        finish="ceramic"
        {...glow(color, active)}
      />
      <TetrisPiece
        detail={detail}
        cells={[
          [0, 0],
          [1, 0],
          [2, 0],
          [3, 0],
        ]}
        color="#42c6dd"
        position={[-0.42, 0.19, 0]}
      />
      <TetrisPiece
        detail={detail}
        cells={[
          [0, 0],
          [0, 1],
          [1, 0],
          [1, 1],
        ]}
        color="#f2cc3f"
        position={[-0.26, 0.35, 0]}
      />
      <TetrisPiece
        detail={detail}
        cells={[
          [0, 0],
          [1, 0],
          [2, 0],
          [1, 1],
        ]}
        color="#9d61d8"
        position={[-0.26, 0.67, 0]}
      />
      {hi ? (
        <TetrisPiece
          detail={detail}
          cells={[
            [0, 0],
            [1, 0],
            [1, 1],
            [2, 1],
          ]}
          color="#51b868"
          position={[-0.18, 0.99, 0]}
        />
      ) : null}
      <group ref={wrong} position={[0.33, 0.65, 0.03]} rotation={[0, 0, 0.16]}>
        <TetrisPiece
          detail={detail}
          cells={[
            [0, 0],
            [0, 1],
            [0, 2],
            [1, 0],
          ]}
          color="#e14c4c"
          position={[0, 0, 0]}
        />
      </group>
      <group ref={burst} position={[0.37, 0.84, 0.11]}>
        <SparkBurst color={color} active={active} />
      </group>
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <Box
            size={[0.035, 0.9, 0.03]}
            position={[side * 0.52, 0.55, -0.12]}
            color={PALETTE.steel}
            finish="iron"
          />
          <Box
            size={[0.06, 0.05, 0.06]}
            position={[side * 0.52, 0.11, -0.12]}
            color={PALETTE.iron}
            finish="iron"
          />
          {hi
            ? [0, 1, 2, 3].map((rung) => (
                <Box
                  key={rung}
                  size={[0.052, 0.012, 0.042]}
                  position={[side * 0.52, 0.24 + rung * 0.22, -0.11]}
                  color={rung === 0 ? color : PALETTE.brass}
                  finish="brass"
                  {...(rung === 0 ? glow(color, active, 0.8) : {})}
                />
              ))
            : null}
        </group>
      ))}
    </group>
  );
}
