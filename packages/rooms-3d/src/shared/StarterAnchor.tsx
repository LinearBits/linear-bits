import type { Room } from '../types';
import {
  Box,
  Cylinder,
  Sphere,
  surfaceMaterial,
  unitIcosahedron,
  unitTorus,
  type Vec3,
} from './primitives';

type Point = Vec3;

function Block({
  position,
  size,
  color,
  metalness = 0,
}: {
  position: Point;
  size: Point;
  color: string;
  metalness?: number;
}) {
  return (
    <Box
      position={position}
      size={size}
      color={color}
      roughness={0.74}
      metalness={metalness}
      castShadow
      receiveShadow
    />
  );
}

function Post({
  position,
  radius,
  height,
  color,
}: {
  position: Point;
  radius: number;
  height: number;
  color: string;
}) {
  return (
    <Cylinder
      position={position}
      radiusTop={radius}
      radiusBottom={radius}
      height={height}
      segments={32}
      color={color}
      roughness={0.66}
      castShadow
      receiveShadow
    />
  );
}

export function StarterAnchor({ room, accent }: { room: Room; accent: string }) {
  const kind = room.preparation[0]?.kind ?? 'none';
  const seed = [...room.id].reduce((total, character) => total + character.charCodeAt(0), 0);
  const core =
    kind === 'sorted' ? (
      <group>
        <Post position={[-0.29, 0, 0]} radius={0.11} height={0.85} color="#cfaa62" />
        <Post position={[0.29, 0, 0]} radius={0.11} height={0.85} color="#cfaa62" />
        <Block position={[0, 0.1, 0]} size={[0.38, 0.12, 0.12]} color={accent} metalness={0.35} />
      </group>
    ) : kind === 'index' ? (
      <group>
        {[-0.28, 0, 0.28].flatMap((x) =>
          [-0.28, 0, 0.28].map((z) => (
            <Block
              key={`${x}-${z}`}
              position={[x, x === z ? 0.28 : 0, z]}
              size={[0.19, 0.19, 0.19]}
              color={x === z ? '#f8cf77' : accent}
              metalness={0.22}
            />
          )),
        )}
      </group>
    ) : kind === 'frontier' || kind === 'visited' ? (
      <group>
        {Array.from({ length: 7 }, (_, index) => {
          const angle = (index * Math.PI * 2) / 7;
          return (
            <Sphere
              key={index}
              position={[Math.cos(angle) * 0.48, index % 2 ? 0.14 : 0, Math.sin(angle) * 0.48]}
              radius={0.11}
              segments={12}
              color={index === seed % 7 ? '#f8cf77' : accent}
              roughness={0.3}
              castShadow
            />
          );
        })}
        <mesh
          rotation={[Math.PI / 2, 0, 0]}
          scale={0.48}
          geometry={unitTorus(0.015 / 0.48, 6, 48)}
          material={surfaceMaterial({ color: accent, roughness: 1, metalness: 0 })}
        />
      </group>
    ) : kind === 'clone' ? (
      <group>
        <Block
          position={[-0.23, -0.02, 0.11]}
          size={[0.48, 0.48, 0.48]}
          color={accent}
          metalness={0.2}
        />
        <Block
          position={[0.24, 0.18, -0.11]}
          size={[0.48, 0.48, 0.48]}
          color="#f4c875"
          metalness={0.2}
        />
      </group>
    ) : kind === 'aux' ? (
      <group>
        <mesh
          position={[0, 0, 0]}
          rotation={[0, (seed % 10) / 10, 0]}
          scale={0.42}
          geometry={unitIcosahedron(0)}
          material={surfaceMaterial({ color: accent, metalness: 0.28, roughness: 0.34 })}
          castShadow
        />
        <mesh
          rotation={[Math.PI / 2.5, 0, 0]}
          scale={0.63}
          geometry={unitTorus(0.025 / 0.63, 8, 60)}
          material={surfaceMaterial({ color: '#f7d894', roughness: 1, metalness: 0 })}
        />
      </group>
    ) : kind === 'in-place' ? (
      <group>
        <Block position={[0, 0, 0]} size={[0.68, 0.18, 0.68]} color={accent} />
        <Block position={[0, 0.2, 0]} size={[0.4, 0.18, 0.4]} color="#f8cf77" />
      </group>
    ) : (
      <mesh
        castShadow
        rotation={[(seed % 7) / 10, (seed % 13) / 10, 0]}
        scale={0.49}
        geometry={unitIcosahedron(1)}
        material={surfaceMaterial({
          color: accent,
          emissive: accent,
          emissiveIntensity: 0.31,
          metalness: 0.33,
          roughness: 0.34,
        })}
      />
    );
  return (
    <group position={[0, 0.82, 0]} scale={0.82}>
      {core}
    </group>
  );
}
