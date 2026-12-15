/**
 * Portrait cards for the cast members who already have official art.
 *
 * The card stands its canon height with its feet on y = 0 and turns to face
 * the orbit camera. A small idle bob lives on a child of `rig.root`, so an
 * anchor can still raise, hop, or kneel the whole card through `poseCharacter`
 * without the bob overwriting that motion. Limb refs stay unset.
 *
 * Room props stay in the space the anchor already authored: humanoids in the
 * shared 0.95 m skeleton (then scaled to canon height), creatures and Bitty
 * in metres at their canon height. Holds sit at the old wrist instead of on
 * a swinging arm.
 */

import { useLayoutEffect, useRef, type Ref } from 'react';
import { Billboard, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { SKELETON } from '../../shared/character';
import { useActiveFrame } from '../../shared/useActiveFrame';
import { CAST_HEIGHT, type CastFigureProps, type CityCharacterId } from './types';

export const PORTRAIT_STANDEE_FILES = {
  'h-detective': 'h-512.webp',
  'bruno-uno': 'bruno-512.webp',
  'professor-quest': 'quest-512.webp',
  'ness-detective': 'ness-512.webp',
  'dex-spellman': 'dex-512.webp',
  'link-lincoln': 'link-512.webp',
  gigabyte: 'gigabyte-512.webp',
  'leo-inventor': 'leo-512.webp',
  badger: 'badger-512.webp',
  'tya-detective': 'tya-512.webp',
  bitty: 'bitty-512.webp',
  buffer: 'buffer-512.webp',
} as const satisfies Partial<Record<CityCharacterId, string>>;

export type PortraitStandeeId = keyof typeof PORTRAIT_STANDEE_FILES;

/**
 * Frame width for the Kids PD humanoids, matching `CAST_BUILD` in `kidsPd.tsx`.
 * Applied to props only — the portrait itself stays square to its image.
 */
export const PORTRAIT_STANDEE_BUILD = {
  'h-detective': 1.05,
  'ness-detective': 0.93,
  'tya-detective': 0.94,
  'leo-inventor': 0.96,
} as const satisfies Partial<Record<PortraitStandeeId, number>>;

const SKELETON_FIGURES = new Set<PortraitStandeeId>([
  'h-detective',
  'ness-detective',
  'tya-detective',
  'leo-inventor',
  'professor-quest',
  'dex-spellman',
  'link-lincoln',
  'bruno-uno',
]);

/** Wrist, in the 0.95 m skeleton, where a hold used to hang off the hand. */
const HOLD_Y = SKELETON.wrist;
const HOLD_X = 0.16;
const HOLD_Z = 0.05;
const BOB = 0.02;

export function portraitStandeeUrl(id: PortraitStandeeId, baseUrl?: string): string {
  const base =
    baseUrl ?? (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return `${base}assets/city-cast/${PORTRAIT_STANDEE_FILES[id]}`;
}

/** Standing height in metres. At scale 1 this is the canon height. */
export function portraitStandeeHeight(id: PortraitStandeeId, scale = 1): number {
  return CAST_HEIGHT[id] * scale;
}

function standeeBuild(id: PortraitStandeeId): number {
  switch (id) {
    case 'h-detective':
    case 'ness-detective':
    case 'tya-detective':
    case 'leo-inventor':
      return PORTRAIT_STANDEE_BUILD[id];
    default:
      return 1;
  }
}

function bobPhase(id: PortraitStandeeId): number {
  let phase = 0;
  for (let index = 0; index < id.length; index += 1) phase += id.charCodeAt(index);
  return phase * 0.17;
}

/** Attaches an anchor handle without passing `undefined` into `ref`. */
export function PoseHandle({ nodeRef }: { nodeRef: Ref<THREE.Group> | undefined }) {
  if (!nodeRef) return null;
  return <group ref={nodeRef} />;
}

type PortraitStandeeProps = CastFigureProps & { id: PortraitStandeeId };

export function PortraitStandee({
  id,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  detail,
  color,
  active,
  rig,
  mirror = false,
  leftHold,
  rightHold,
  children,
}: PortraitStandeeProps) {
  const texture = useTexture(portraitStandeeUrl(id));
  const bob = useRef<THREE.Group>(null);
  const phase = bobPhase(id);

  useLayoutEffect(() => {
    texture.userData = { ...texture.userData, sharedLoaderCache: true };
    const anisotropy = detail === 'high' ? 8 : 2;
    if (texture.colorSpace === THREE.SRGBColorSpace && texture.anisotropy === anisotropy) return;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
  }, [texture, detail]);

  useActiveFrame(active, ({ clock }) => {
    if (bob.current) {
      bob.current.position.y = active ? Math.sin(clock.elapsedTime * 1.6 + phase) * BOB : 0;
    }
  });

  const image = texture.image as { width?: number; height?: number };
  const aspect = image.width && image.height ? image.width / image.height : 1;
  const height = portraitStandeeHeight(id, scale);
  const width = height * aspect;
  const frame = 0.012;
  const humanoid = SKELETON_FIGURES.has(id);
  const figure = humanoid ? (CAST_HEIGHT[id] / 0.95) * scale : scale;
  const build = standeeBuild(id);
  const holdSide = mirror ? -1 : 1;

  return (
    <group position={position} rotation={rotation}>
      <group ref={rig?.root ?? null}>
        <group ref={bob}>
          <Billboard>
            <mesh position={[0, (height + frame) / 2, -0.006]}>
              <planeGeometry args={[width + frame * 2, height + frame]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={active ? 0.9 : 0.28}
                side={THREE.DoubleSide}
                toneMapped={false}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0, height / 2, 0]}>
              <planeGeometry args={[width, height]} />
              <meshBasicMaterial map={texture} side={THREE.DoubleSide} toneMapped={false} />
            </mesh>
          </Billboard>
          <group scale={[figure * build, figure, figure * build]}>
            {leftHold ? (
              <group position={[-holdSide * HOLD_X, HOLD_Y, HOLD_Z]}>{leftHold}</group>
            ) : null}
            {rightHold ? (
              <group position={[holdSide * HOLD_X, HOLD_Y, HOLD_Z]}>{rightHold}</group>
            ) : null}
            {children}
          </group>
        </group>
      </group>
    </group>
  );
}
