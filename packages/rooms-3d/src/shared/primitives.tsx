import { forwardRef, memo, type ReactNode } from 'react';
import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FINISH, PALETTE, shade, type FinishName } from './materials';

export type Vec3 = [number, number, number];

type SurfaceProps = {
  color: string;
  finish?: FinishName | undefined;
  roughness?: number | undefined;
  metalness?: number | undefined;
  emissive?: string | undefined;
  emissiveIntensity?: number | undefined;
  opacity?: number | undefined;
  transparent?: boolean | undefined;
  depthWrite?: boolean | undefined;
};

export type BoxProps = SurfaceProps & {
  position?: Vec3 | undefined;
  size: Vec3;
  rotation?: Vec3 | undefined;
  castShadow?: boolean;
  receiveShadow?: boolean;
};

let boxGeometry: THREE.BoxGeometry | null = null;
const materialCache = new Map<string, THREE.MeshStandardMaterial>();
const sphereCache = new Map<string, THREE.SphereGeometry>();
const cylinderCache = new Map<string, THREE.CylinderGeometry>();
const torusCache = new Map<string, THREE.TorusGeometry>();
const icosahedronCache = new Map<number, THREE.IcosahedronGeometry>();
const roundedCache = new Map<string, THREE.BufferGeometry>();

/**
 * Largest extent (metres) at which a piece casts a shadow unless it says
 * otherwise. Every caster is drawn again in the shadow pass, and a furnished
 * room is thousands of small props whose shadows cover a few texels of the map.
 */
export const SHADOW_CASTER_MIN = 0.3;

export function castsShadow(...extents: number[]): boolean {
  return Math.max(...extents.map(Math.abs)) >= SHADOW_CASTER_MIN;
}

function unitBox(): THREE.BoxGeometry {
  if (!boxGeometry) {
    boxGeometry = new THREE.BoxGeometry(1, 1, 1);
  }
  return boxGeometry;
}

function pruneCache<K, T extends object>(cache: Map<K, T>, active: ReadonlySet<object>): void {
  for (const [key, resource] of cache) {
    if (!active.has(resource)) cache.delete(key);
  }
}

const externalCaches: Map<unknown, object>[] = [];

export function registerRoomPrimitiveCache<K, T extends object>(cache: Map<K, T>): void {
  const generic = cache as unknown as Map<unknown, object>;
  if (!externalCaches.includes(generic)) {
    externalCaches.push(generic);
  }
}

export function pruneUnusedRoomPrimitiveCaches(active: ReadonlySet<object>): void {
  if (boxGeometry && !active.has(boxGeometry)) {
    boxGeometry = null;
  }
  pruneCache(materialCache, active);
  pruneCache(sphereCache, active);
  pruneCache(cylinderCache, active);
  pruneCache(torusCache, active);
  pruneCache(icosahedronCache, active);
  pruneCache(roundedCache, active);
  for (const cache of externalCaches) {
    pruneCache(cache, active);
  }
}

function material({
  color,
  finish = 'timber',
  roughness,
  metalness,
  emissive = '#000000',
  emissiveIntensity = 0,
  opacity = 1,
  transparent = opacity < 1,
  depthWrite = true,
}: SurfaceProps): THREE.MeshStandardMaterial {
  const preset = FINISH[finish];
  const key = [
    color,
    finish,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
    opacity,
    transparent,
    depthWrite,
  ].join(':');
  let cached = materialCache.get(key);
  if (!cached) {
    cached = new THREE.MeshStandardMaterial({
      color,
      roughness: roughness ?? preset.roughness,
      metalness: metalness ?? preset.metalness,
      emissive,
      emissiveIntensity,
      opacity,
      transparent,
      depthWrite,
    });
    materialCache.set(key, cached);
  }
  return cached;
}

export const surfaceMaterial = material;

export function Surface(props: SurfaceProps) {
  return <primitive object={material(props)} attach="material" dispose={null} />;
}

export function unitIcosahedron(detail = 1): THREE.IcosahedronGeometry {
  const level = Number.isFinite(detail) ? Math.max(0, Math.round(detail)) : 1;
  let geometry = icosahedronCache.get(level);
  if (!geometry) {
    geometry = new THREE.IcosahedronGeometry(1, level);
    icosahedronCache.set(level, geometry);
  }
  return geometry;
}

export function unitSphere(widthSegments = 18, heightSegments = 14): THREE.SphereGeometry {
  const width = Math.max(3, Math.round(widthSegments));
  const height = Math.max(2, Math.round(heightSegments));
  const key = `${width}:${height}`;
  let geometry = sphereCache.get(key);
  if (!geometry) {
    geometry = new THREE.SphereGeometry(1, width, height);
    sphereCache.set(key, geometry);
  }
  return geometry;
}

export function unitCone(segments = 16): THREE.CylinderGeometry {
  const sides = Math.max(3, Math.round(segments));
  const key = `0:${sides}`;
  let geometry = cylinderCache.get(key);
  if (!geometry) {
    geometry = new THREE.CylinderGeometry(0, 1, 1, sides);
    cylinderCache.set(key, geometry);
  }
  return geometry;
}

export function unitTorus(
  tubeRatio: number,
  radialSegments = 6,
  tubularSegments = 16,
  arc = Math.PI * 2,
): THREE.TorusGeometry {
  const tube = Number.isFinite(tubeRatio)
    ? Math.max(0.001, Math.round(Math.abs(tubeRatio) * 1000) / 1000)
    : 0.25;
  const radial = Math.max(3, Math.round(radialSegments));
  const tubular = Math.max(3, Math.round(tubularSegments));
  const sweep = Number.isFinite(arc) ? Math.max(0, Math.min(arc, Math.PI * 2)) : Math.PI * 2;
  const key = `${tube}:${radial}:${tubular}:${sweep.toFixed(4)}`;
  let geometry = torusCache.get(key);
  if (!geometry) {
    geometry = new THREE.TorusGeometry(1, tube, radial, tubular, sweep);
    torusCache.set(key, geometry);
  }
  return geometry;
}

export const Box = memo(
  forwardRef<THREE.Mesh, BoxProps>(function Box(
    {
      position = [0, 0, 0],
      size,
      rotation = [0, 0, 0],
      castShadow = castsShadow(...size),
      receiveShadow = true,
      ...surface
    },
    ref,
  ) {
    return (
      <mesh
        ref={ref}
        position={position}
        rotation={rotation}
        scale={size}
        geometry={unitBox()}
        material={material(surface)}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      />
    );
  }),
);

function filletFraction(radius: number, edge: number): number {
  const fraction = radius / edge;
  if (!Number.isFinite(fraction) || fraction <= 0) return 0.004;
  const max = 1 / 2.05;
  if (fraction >= max) return max;
  const level = Math.round(Math.log(max / fraction) / Math.log(1.5));
  return max / 1.5 ** level;
}

function roundedGeometry(size: Vec3, radius: number, smoothness: number): THREE.BufferGeometry {
  const shortest = Math.min(...size.map(Math.abs));
  const authored = Math.min(Math.abs(radius), shortest / 2.05);
  const fillets = size.map((edge) => filletFraction(authored, Math.abs(edge))) as Vec3;
  const bevelSegments = Math.max(...fillets) >= 0.2 ? 4 : 2;
  const curveSegments = Math.min(4, Math.max(1, Math.round(smoothness)));
  const key = `${fillets.map((fraction) => fraction.toFixed(5)).join(':')}:${curveSegments}:${bevelSegments}`;
  let geometry = roundedCache.get(key);
  if (geometry) return geometry;

  const [width, height, depth] = fillets.map((fraction) => 1 / fraction) as Vec3;
  const inset = 1 - 0.00001;
  const shape = new THREE.Shape();
  shape.absarc(0.00001, 0.00001, 0.00001, -Math.PI / 2, -Math.PI, true);
  shape.absarc(0.00001, height - inset * 2, 0.00001, Math.PI, Math.PI / 2, true);
  shape.absarc(width - inset * 2, height - inset * 2, 0.00001, Math.PI / 2, 0, true);
  shape.absarc(width - inset * 2, 0.00001, 0.00001, 0, -Math.PI / 2, true);
  const extruded = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2,
    bevelEnabled: true,
    bevelSegments,
    steps: 1,
    bevelSize: inset,
    bevelThickness: 1,
    curveSegments,
  });
  extruded.center();
  const creased = toCreasedNormals(extruded, 0.4);
  extruded.dispose();
  creased.applyMatrix4(new THREE.Matrix4().makeScale(...fillets));
  geometry = mergeVertices(creased, 1e-5);
  creased.dispose();
  roundedCache.set(key, geometry);
  return geometry;
}

export const SoftBox = memo(function SoftBox({
  position = [0, 0, 0],
  size,
  rotation = [0, 0, 0],
  radius = 0.05,
  smoothness = 2,
  castShadow = castsShadow(...size),
  receiveShadow = true,
  ...surface
}: BoxProps & { radius?: number; smoothness?: number }) {
  return (
    <mesh
      position={position}
      rotation={rotation}
      scale={size}
      geometry={roundedGeometry(size, radius, smoothness)}
      material={material(surface)}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  );
});

export const Cylinder = memo(function Cylinder({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  radiusTop,
  radiusBottom = radiusTop,
  height,
  segments = 16,
  castShadow = castsShadow(2 * radiusTop, 2 * radiusBottom, height),
  receiveShadow = true,
  ...surface
}: SurfaceProps & {
  position?: Vec3;
  rotation?: Vec3;
  radiusTop: number;
  radiusBottom?: number;
  height: number;
  segments?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const base = Math.max(0.0001, Math.abs(radiusBottom));
  const ratio = Math.round((radiusTop / base) * 16) / 16;
  const key = `${ratio}:${segments}`;
  let geometry = cylinderCache.get(key);
  if (!geometry) {
    geometry = new THREE.CylinderGeometry(ratio, 1, 1, segments);
    cylinderCache.set(key, geometry);
  }
  return (
    <mesh
      position={position}
      rotation={rotation}
      scale={[base, height, base]}
      geometry={geometry}
      material={material(surface)}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  );
});

export const Sphere = memo(function Sphere({
  position = [0, 0, 0],
  radius,
  segments = 18,
  scale = 1,
  castShadow = castsShadow(2 * radius * Math.max(...(typeof scale === 'number' ? [scale] : scale))),
  ...surface
}: SurfaceProps & {
  position?: Vec3;
  radius: number;
  segments?: number;
  scale?: Vec3 | number;
  castShadow?: boolean;
}) {
  const geometry = unitSphere(segments, Math.max(8, Math.round(segments * 0.75)));
  const extra = typeof scale === 'number' ? [scale, scale, scale] : scale;
  return (
    <mesh
      position={position}
      scale={[radius * extra[0]!, radius * extra[1]!, radius * extra[2]!]}
      geometry={geometry}
      material={material(surface)}
      castShadow={castShadow}
      receiveShadow
    />
  );
});

export type RingProps = SurfaceProps & {
  position?: Vec3 | undefined;
  rotation?: Vec3 | undefined;
  radius: number;
  tube: number;
  segments?: number | undefined;
  radialSegments?: number | undefined;
  arc?: number | undefined;
  scale?: Vec3 | undefined;
  castShadow?: boolean | undefined;
  receiveShadow?: boolean | undefined;
};

export function Ring({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  radius,
  tube,
  finish = 'brass',
  segments = 18,
  radialSegments = 8,
  arc = Math.PI * 2,
  scale,
  castShadow = castsShadow(2 * radius),
  receiveShadow = true,
  ...surface
}: RingProps) {
  return (
    <mesh
      position={position}
      rotation={rotation}
      scale={scale ? [radius * scale[0], radius * scale[1], radius * scale[2]] : radius}
      geometry={unitTorus(tube / radius, radialSegments, segments, arc)}
      material={material({ ...surface, finish })}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  );
}

export function Rug({
  width,
  depth,
  color,
  position = [0, 0, 0],
  field = '#25302c',
}: {
  width: number;
  depth: number;
  color: string;
  position?: Vec3;
  field?: string;
}) {
  return (
    <group position={position}>
      <SoftBox
        size={[width, 0.03, depth]}
        radius={0.12}
        smoothness={1}
        color={color}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[width * 0.84, 0.035, depth * 0.82]}
        radius={0.1}
        smoothness={1}
        position={[0, 0.006, 0]}
        color={field}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[width * 0.52, 0.04, depth * 0.5]}
        radius={0.08}
        smoothness={1}
        position={[0, 0.012, 0]}
        color={shade(color, -0.2)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

export function Picture({
  width,
  height,
  position = [0, 0, 0],
  rotationY = 0,
  frame = PALETTE.walnut,
  mat = '#e7dcc6',
  children,
}: {
  width: number;
  height: number;
  position?: Vec3;
  rotationY?: number;
  frame?: string;
  mat?: string;
  children?: ReactNode;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <SoftBox
        size={[width, height, 0.05]}
        radius={0.02}
        smoothness={1}
        color={frame}
        finish="polishedTimber"
      />
      <Box
        size={[width * 0.86, height * 0.84, 0.02]}
        position={[0, 0, 0.035]}
        color={mat}
        finish="paintedTrim"
        castShadow={false}
      />
      <group position={[0, 0, 0.05]}>{children}</group>
    </group>
  );
}
