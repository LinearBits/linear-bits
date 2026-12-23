import { PALETTE, seededRange, shade } from '@linearbits/rooms-3d/shared/materials';
import { Box, Cylinder, Sphere } from '@linearbits/rooms-3d/shared/primitives';
import {
  CHARRED,
  HEMP,
  IRON,
  IRON_PALE,
  Ring,
  TIMBER,
  TIMBER_PALE,
  lit,
} from '@linearbits/rooms-3d/shared/cabinPrimitives';

export function HeapDeckProps({
  color,
  active,
  high,
  seed,
}: {
  color: string;
  active: boolean;
  high: boolean;
  seed: string;
}) {
  return (
    <group>
      {/* the lightest load of all, never worth lifting off the deck */}
      <group position={[0.4, 0, 0.2]} rotation={[0, -0.22, 0]}>
        <Box
          position={[0, 0.095, 0]}
          size={[0.28, 0.19, 0.24]}
          color={shade(TIMBER, -0.06)}
          finish="timber"
        />
        {high
          ? [-0.05, 0.05].map((y) => (
              <Box
                key={`slat${y}`}
                position={[0, 0.095 + y, 0.125]}
                size={[0.29, 0.05, 0.012]}
                color={TIMBER_PALE}
                finish="timber"
                castShadow={false}
              />
            ))
          : null}
        {high
          ? [-1, 1].map((sx) => (
              <Box
                key={`band${sx}`}
                position={[sx * 0.145, 0.095, 0]}
                size={[0.012, 0.2, 0.25]}
                color={IRON}
                finish="iron"
                castShadow={false}
              />
            ))
          : null}
        {high ? (
          <Sphere
            position={[0, 0.2, 0]}
            radius={0.026}
            segments={8}
            color={IRON_PALE}
            finish="iron"
            castShadow={false}
          />
        ) : null}
      </group>

      {/* two sacks flat on the deck, and the cleat the fall is made fast to */}
      {high
        ? [-0.3, -0.1].map((x, index) => (
            <group
              key={x}
              position={[x, 0.055, 0.24]}
              rotation={[0, seededRange(seed, 40 + index, -0.5, 0.5), 0]}
            >
              <Sphere
                radius={0.11}
                segments={10}
                scale={[1.1, 0.42, 0.8]}
                color={shade(PALETTE.linen, -0.3)}
                finish="fabric"
                castShadow={false}
              />
              <Sphere
                position={[0.1, 0.01, 0]}
                radius={0.045}
                segments={8}
                scale={[1, 0.6, 0.9]}
                color={shade(PALETTE.linen, -0.24)}
                finish="fabric"
                castShadow={false}
              />
              <Cylinder
                position={[0.13, 0.01, 0]}
                radiusTop={0.014}
                radiusBottom={0.014}
                height={0.03}
                segments={6}
                rotation={[0, 0, Math.PI / 2]}
                color={HEMP}
                finish="fabric"
                castShadow={false}
              />
            </group>
          ))
        : null}
      {/* the loft's tally, chalked on the post: three loads, one hook */}
      {high ? (
        <group position={[0.55, 0.62, 0.06]}>
          <Box size={[0.02, 0.2, 0.15]} color={CHARRED} finish="timber" castShadow={false} />
          {[0.05, 0, -0.05].map((y, index) => (
            <Box
              key={y}
              position={[0.012, y, index === 0 ? 0.03 : -0.02]}
              size={[0.006, 0.02, 0.05]}
              color={PALETTE.linen}
              finish="paintedTrim"
              castShadow={false}
            />
          ))}
          <Box
            position={[0.012, 0.05, -0.045]}
            size={[0.006, 0.012, 0.06]}
            color={color}
            finish="paintedTrim"
            {...lit(color, active, 0.2, 1)}
            castShadow={false}
          />
        </group>
      ) : null}
      {/* a spare coil hung on the near post, and the rope's own becket */}
      {high ? (
        <group position={[-0.55, 0.62, 0.1]}>
          <Ring
            radius={0.07}
            tube={0.014}
            rotation={[0, Math.PI / 2, 0]}
            color={shade(HEMP, -0.04)}
          />
          <Ring
            position={[0, -0.02, 0.01]}
            radius={0.06}
            tube={0.012}
            rotation={[0, Math.PI / 2, 0.2]}
            color={shade(HEMP, 0.08)}
          />
          <Cylinder
            position={[0, 0.07, 0]}
            rotation={[0, 0, Math.PI / 2]}
            radiusTop={0.012}
            radiusBottom={0.012}
            height={0.06}
            segments={6}
            color={IRON_PALE}
            finish="iron"
            castShadow={false}
          />
        </group>
      ) : null}
      {high ? (
        <group position={[-0.55, 0.16, 0.16]}>
          <Box size={[0.05, 0.03, 0.16]} color={IRON} finish="iron" castShadow={false} />
          {[-1, 1].map((side) => (
            <Cylinder
              key={side}
              position={[0, 0.02, side * 0.06]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.014}
              radiusBottom={0.014}
              height={0.05}
              segments={6}
              color={IRON_PALE}
              finish="iron"
              castShadow={false}
            />
          ))}
          <Cylinder
            position={[0, -0.02, 0]}
            radiusTop={0.03}
            radiusBottom={0.03}
            height={0.05}
            segments={8}
            color={shade(HEMP, -0.06)}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}
