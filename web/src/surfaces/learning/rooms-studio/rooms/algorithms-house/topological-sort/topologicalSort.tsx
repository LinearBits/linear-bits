/**
 * Prerequisite dominoes — topological sort.
 *
 * Each task domino falls only after its prerequisite dominoes fall.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, shade } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, SoftBox, Sphere } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import { Link, Ring, Stage } from '@linearbits/rooms-3d/shared/crossoverPrimitives';

function TaskDomino({ index, color, fine }: { index: number; color: string; fine: boolean }) {
  // A domino you can read as a task card: a bevelled face, a scored divider, a
  // title bar, a ruled line and pips for its dependency count.
  return (
    <group>
      <SoftBox
        size={[0.13, 0.3, 0.085]}
        radius={0.018}
        position={[0, 0.15, 0]}
        color={color}
        finish="ceramic"
      />
      {fine ? (
        <SoftBox
          size={[0.112, 0.276, 0.006]}
          radius={0.01}
          position={[0, 0.15, 0.044]}
          color={shade(color, 0.14)}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
      <Box
        size={[0.095, 0.023, 0.012]}
        position={[0, 0.21, 0.049]}
        color={PALETTE.linen}
        finish="paintedTrim"
        castShadow={false}
      />
      <Box
        size={[0.065, 0.017, 0.012]}
        position={[-0.015, 0.165, 0.049]}
        color={PALETTE.linen}
        finish="paintedTrim"
        castShadow={false}
      />
      {fine ? (
        <>
          {/* The scored line every domino carries between its two halves. */}
          <Box
            size={[0.1, 0.006, 0.012]}
            position={[0, 0.128, 0.049]}
            color={shade(color, -0.3)}
            finish="ceramic"
            castShadow={false}
          />
          <Box
            size={[0.048, 0.013, 0.012]}
            position={[-0.024, 0.142, 0.049]}
            color={PALETTE.linen}
            finish="paintedTrim"
            castShadow={false}
          />
          {/* Chamfer the top edge so the stack reads as stacked, not extruded. */}
          <Box
            size={[0.118, 0.012, 0.072]}
            position={[0, 0.297, 0]}
            color={shade(color, 0.2)}
            finish="ceramic"
            castShadow={false}
          />
        </>
      ) : null}
      {fine
        ? Array.from({ length: (index % 3) + 1 }, (_, dot) => (
            <Sphere
              key={dot}
              position={[-0.032 + dot * 0.032, 0.085, 0.052]}
              radius={0.011}
              segments={7}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

export function TopologicalDominoAnchor({ color, active, detail }: AnchorProps) {
  const dominoes = useRef<(THREE.Group | null)[]>([]);
  const branchDomino = useRef<THREE.Group>(null);
  const chalk = useRef<THREE.Group>(null);
  const fine = detail === 'high';
  const positions = [
    [-0.4, 0.16, 0],
    [-0.24, 0.26, 0],
    [-0.08, 0.36, 0],
    [0.08, 0.46, 0],
    [0.24, 0.56, 0],
    [0.4, 0.66, 0],
  ] as const;

  useActiveFrame(active, ({ clock }) => {
    const cycle = active ? (clock.elapsedTime * 0.72) % 7 : 0;
    /**
     * A domino falls, and then it SETTLES. Easing the last of the tip with a
     * small overshoot is what separates a topple from a rotation: without it
     * every card lands at exactly 1.18 rad on the same frame it arrives.
     */
    const topple = (t: number) => {
      const fall = THREE.MathUtils.clamp(t, 0, 1);
      const eased = fall * fall * (3 - 2 * fall);
      const bounce = fall > 0.86 ? Math.sin((fall - 0.86) * 22) * (1 - fall) * 0.5 : 0;
      return -(eased + bounce) * 1.18;
    };

    dominoes.current.forEach((domino, index) => {
      if (!domino) return;
      if (!active) {
        domino.rotation.z = 0;
        domino.rotation.y = Math.PI;
        return;
      }
      const trigger = index === 0 ? 0 : 1.35 + (index - 1) * 0.78;
      domino.rotation.z = topple(cycle - trigger);
      // A card twists very slightly as it goes over — nothing falls square.
      domino.rotation.y =
        Math.PI + Math.sin(index * 1.7) * 0.06 * THREE.MathUtils.clamp(cycle - trigger, 0, 1);
    });
    if (branchDomino.current) {
      branchDomino.current.rotation.z = active ? topple(cycle - 0.25) : 0;
    }
    if (chalk.current) {
      // The order marker walks the row as each dependency is discharged.
      const done = active
        ? THREE.MathUtils.clamp((cycle - 1.35) / 0.78 + 1, 0, positions.length)
        : 0;
      const step = Math.min(positions.length - 1, Math.floor(done));
      chalk.current.position.x = positions[step]![0];
      chalk.current.position.y = positions[step]![1] - 0.1;
      chalk.current.visible = active && done > 0;
    }
  });

  // Authored with its slate on the -z side of the walnut backing: turned so the
  // board, its dominoes and the links between them face the viewer, with the
  // lean flipped so the board still tips back rather than forward.
  return (
    <group rotation={[0, Math.PI, 0]}>
      <Stage color={color}>
        <group position={[0, 0.02, 0]} rotation={[0.08, 0, 0]}>
          <SoftBox
            size={[1.08, 0.9, 0.055]}
            radius={0.035}
            position={[0, 0.52, 0.07]}
            color={PALETTE.walnutDark}
            finish="polishedTimber"
          />
          <Box
            size={[0.99, 0.81, 0.025]}
            position={[0, 0.52, 0.035]}
            color={PALETTE.slate}
            finish="stone"
          />
          <Box
            size={[1.04, 0.026, 0.07]}
            position={[0, 0.95, 0.055]}
            color={PALETTE.brass}
            finish="brass"
          />
          <Box
            size={[1.04, 0.026, 0.07]}
            position={[0, 0.09, 0.055]}
            color={PALETTE.brass}
            finish="brass"
          />
          {fine ? (
            <>
              {/* Board furniture: a frame, a chalk ledge and its stub. */}
              {([-1, 1] as const).map((side) => (
                <Box
                  key={side}
                  size={[0.03, 0.9, 0.062]}
                  position={[side * 0.525, 0.52, 0.058]}
                  color={PALETTE.walnutDark}
                  finish="polishedTimber"
                />
              ))}
              <Box
                size={[1.04, 0.03, 0.11]}
                position={[0, 0.06, 0.088]}
                color={PALETTE.oak}
                finish="timber"
              />
              <Cylinder
                position={[-0.42, 0.09, 0.1]}
                radiusTop={0.014}
                height={0.05}
                rotation={[0, 0, Math.PI / 2]}
                segments={8}
                color={PALETTE.linen}
                finish="stone"
              />
              {/* The order the sort produced, ruled along the ledge. */}
              {positions.map((position, index) => (
                <Box
                  key={index}
                  size={[0.018, 0.018, 0.01]}
                  position={[position[0], 0.115, 0.09]}
                  color={index === positions.length - 1 ? color : PALETTE.brass}
                  finish="brass"
                  castShadow={false}
                />
              ))}
            </>
          ) : null}
          {positions.map((position, index) => {
            const taskColor =
              index === positions.length - 1 ? color : index % 2 ? '#e6765b' : '#4e91c8';
            return (
              <group key={index}>
                <group
                  ref={(node) => {
                    dominoes.current[index] = node;
                  }}
                  position={position}
                  rotation={[0, Math.PI, 0]}
                >
                  <TaskDomino index={index} color={taskColor} fine={fine} />
                </group>
                {index < positions.length - 1 ? (
                  <Link
                    from={[position[0] + 0.05, position[1] + 0.14, -0.052]}
                    to={[positions[index + 1]![0] - 0.05, positions[index + 1]![1] + 0.14, -0.052]}
                    radius={0.011}
                    color={PALETTE.brass}
                    finish="brass"
                    emissive={index === 0 ? color : undefined}
                    emissiveIntensity={active ? 0.45 : 0.08}
                  />
                ) : null}
              </group>
            );
          })}
          <group ref={branchDomino} position={[-0.43, 0.55, 0]} rotation={[0, Math.PI, 0]}>
            <TaskDomino index={1} color="#7b62b7" fine={fine} />
          </group>
          <Link
            from={[-0.38, 0.69, -0.054]}
            to={[-0.27, 0.4, -0.054]}
            radius={0.012}
            color={PALETTE.brass}
            finish="brass"
            emissive={color}
            emissiveIntensity={active ? 0.45 : 0.08}
          />
          {/* Marker that walks the row, one task per discharge. */}
          <group ref={chalk} position={[positions[0][0], positions[0][1] - 0.1, 0.075]}>
            <Cylinder
              radiusTop={0.026}
              radiusBottom={0.03}
              height={0.014}
              segments={12}
              color={color}
              finish="ceramic"
              emissive={color}
              emissiveIntensity={active ? 0.85 : 0.15}
            />
            {fine ? (
              <Ring
                position={[0, 0.012, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                radius={0.036}
                tube={0.005}
                color={color}
                finish="brass"
              />
            ) : null}
          </group>
        </group>
      </Stage>
    </group>
  );
}
