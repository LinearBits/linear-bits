import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentRef,
  type ComponentType,
  type ReactNode,
} from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as THREE from 'three';
import type { Scene as ThreeScene } from 'three';
import type { KitRoomPreviewProps } from './kitRooms';
import type { Palace, Room, RoomArchetype } from './rooms';
import { placementFor } from './shared/placement';
import { pruneUnusedRoomPrimitiveCaches } from './shared/primitives';
import type { AuthoredRoomSpec } from './shared/types';
import { RoomMotionContext } from './shared/useActiveFrame';
import {
  ROOM_AMBIENT,
  ROOM_EXPOSURE,
  ROOM_FILL_INTENSITY,
  ROOM_KEY_INTENSITY,
  ROOM_SKY_INTENSITY,
  daylightColors,
  roomHaze,
} from './roomLighting';

/** Closest the orbit may come. Scroll-zoom stops here instead of entering the shell. */
export const CAMERA_CLOSE = 3.2;

/**
 * How far the camera may swing left or right.
 *
 * Wider than this, a close zoom puts the lens beside the room and into the
 * side wall. This angle keeps that closest approach in front of the open side.
 */
const CAMERA_AZIMUTH = 0.6;

/**
 * Eye height for a camera standing `distance` out: the original 3.4 m at the
 * 6.8 m framing, rising gently as a larger room pushes the camera back so the
 * view still looks down onto the plinth instead of across it.
 */
export function cameraHeight(distance: number): number {
  return Math.round((3.4 + Math.max(0, distance - 6.8) * 0.3) * 100) / 100;
}

/** The kit camera stands this many room-widths out, but never nearer than `CAMERA_FLOOR`. */
export const CAMERA_REACH = 1.6;
export const CAMERA_FLOOR = 6.8;

/** Stay in front of the south wall at `CAMERA_AZIMUTH`, and never closer than 3.2 m. */
export function closestCameraDistance(depth: number): number {
  const inFront = (depth / 2 + 0.45) / Math.cos(CAMERA_AZIMUTH);
  return Math.max(CAMERA_CLOSE, inFront);
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(listener: () => void): () => void {
  const query = typeof window.matchMedia === 'function' ? window.matchMedia(REDUCED_MOTION) : null;
  query?.addEventListener?.('change', listener);
  return () => query?.removeEventListener?.('change', listener);
}

function readReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches;
}

const ROOM_VIEW_LABEL = '3D room view. Shift and arrow keys orbit, plus and minus zoom.';
const ROOM_LOAD_FAILED = 'This room could not be loaded.';
const RENDERER_FAILED = 'This device could not draw the 3D room.';
const KEY_ORBIT_STEP = 0.08;
const KEY_ZOOM_STEP = 1.12;
/** [azimuth, polar] direction per arrow key. */
const KEY_TURN: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [1, 0],
  ArrowRight: [-1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** The rooms a host draws: a kit per archetype, plus hand-built rooms keyed `${palaceId}:${roomId}`. */
export type RoomSceneRooms = Readonly<{
  kits: Readonly<Record<RoomArchetype, ComponentType<KitRoomPreviewProps>>>;
  authored?: Readonly<Record<string, AuthoredRoomSpec>>;
}>;

/** The host's classes for the scene's own elements; the kit draws no styles of its own. */
export type RoomSceneClassNames = Readonly<{
  /** The pooled canvas root, moved into whichever scene mounts last. */
  canvasRoot: string;
  host: string;
  focusButton: string;
  /** The loading status and the failure alerts. */
  status: string;
}>;

/** A room's own load failing (a chunk, a kit), or the WebGL renderer failing for every room. */
type SceneFailure = 'room' | 'renderer';

function RoomCamera({
  roomKey,
  position,
  minDistance,
  maxDistance,
  azimuthLimit,
  focusObject,
}: {
  roomKey: string;
  position: [number, number, number];
  minDistance: number;
  maxDistance: number;
  azimuthLimit: number;
  focusObject: boolean;
}) {
  const { camera, invalidate, gl } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const [x, y, z] = position;
  const orbitTarget = useMemo<[number, number, number]>(
    () => [0, focusObject ? 0.65 : 1, 0],
    [focusObject],
  );
  useLayoutEffect(() => {
    camera.position.set(focusObject ? 0 : x, focusObject ? 2.6 : y, focusObject ? minDistance : z);
    camera.zoom = focusObject ? 1.65 : 1;
    camera.updateProjectionMatrix();
    controlsRef.current?.target.set(0, focusObject ? 0.65 : 1, 0);
    controlsRef.current?.update();
    invalidate();
  }, [roomKey, camera, focusObject, invalidate, minDistance, x, y, z]);

  // Keyboard orbit for the focused view: Shift+arrows turn and tilt, +/- zoom.
  // Plain arrows stay with the page, which walks to the next room.
  useEffect(() => {
    const element = gl?.domElement;
    if (!element) return;
    element.tabIndex = 0;
    element.setAttribute('aria-label', ROOM_VIEW_LABEL);
    const onKeyDown = (event: KeyboardEvent) => {
      const controls = controlsRef.current;
      if (!controls || event.altKey || event.ctrlKey || event.metaKey) return;
      const turn = KEY_TURN[event.key];
      if (turn && event.shiftKey) {
        controls.setAzimuthalAngle(controls.getAzimuthalAngle() + turn[0] * KEY_ORBIT_STEP);
        controls.setPolarAngle(controls.getPolarAngle() + turn[1] * KEY_ORBIT_STEP);
      } else if (event.key === '+' || event.key === '=') {
        controls.dollyIn(KEY_ZOOM_STEP);
      } else if (event.key === '-' || event.key === '_') {
        controls.dollyOut(KEY_ZOOM_STEP);
      } else {
        return;
      }
      event.preventDefault();
      controls.update();
      invalidate();
    };
    element.addEventListener('keydown', onKeyDown);
    return () => element.removeEventListener('keydown', onKeyDown);
  }, [gl, invalidate]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enablePan={false}
      minDistance={minDistance}
      maxDistance={maxDistance}
      minAzimuthAngle={-azimuthLimit}
      maxAzimuthAngle={azimuthLimit}
      maxPolarAngle={Math.PI / 2.15}
      target={orbitTarget}
    />
  );
}

function KeyLight({ color }: { color: string }) {
  const light = useRef<THREE.DirectionalLight>(null);
  useLayoutEffect(() => {
    const shadowCamera = light.current?.shadow?.camera;
    if (!(shadowCamera instanceof THREE.OrthographicCamera)) return;
    shadowCamera.near = 0.5;
    shadowCamera.far = 24;
    shadowCamera.left = -8;
    shadowCamera.right = 8;
    shadowCamera.top = 8;
    shadowCamera.bottom = -8;
    shadowCamera.updateProjectionMatrix();
  }, []);
  return (
    <directionalLight
      ref={light}
      position={[4, 9, 5]}
      intensity={ROOM_KEY_INTENSITY}
      color={color}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-bias={-0.00015}
    />
  );
}

function SceneReady({
  roomKey,
  onReady,
  onResourcesReady,
}: {
  roomKey: string;
  onReady: (key: string) => void;
  onResourcesReady: (scene: ThreeScene) => void;
}) {
  const { scene } = useThree();
  useEffect(() => {
    onResourcesReady(scene);
    onReady(roomKey);
  }, [roomKey, onReady, onResourcesReady, scene]);
  return null;
}

type SceneProps = {
  room: Room;
  palace: Palace;
  rooms: RoomSceneRooms;
  active: boolean;
  focusObject: boolean;
  /** Changes with the owner, the room, and each retry so failed boundaries remount. */
  attempt: string;
  retryCount: number;
  onReady: (key: string) => void;
  onError: (key: string, failure: SceneFailure) => void;
};

/**
 * Contains a room that fails to load (a chunk that will not download, a kit
 * that throws) to that room. Without it the error unmounts the whole pooled
 * canvas root and the "Preparing the room…" status never clears. Keyed by room
 * so picking another room retries from a clean slate.
 */
class RoomLoadBoundary extends Component<
  {
    roomKey: string;
    onError: (key: string, failure: SceneFailure) => void;
    onResourcesReady: (scene: ThreeScene | null) => void;
    children: ReactNode;
  },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    console.error(`[rooms-3d] room ${this.props.roomKey} failed to load`, error);
    this.props.onResourcesReady(null);
    this.props.onError(this.props.roomKey, 'room');
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

type CanvasBoundaryProps = {
  roomKey: string | null;
  attempt: string | null;
  onError: ((key: string, failure: SceneFailure) => void) | null;
  children: ReactNode;
};

type CanvasBoundaryState = { failed: boolean; attempt: string | null };

/**
 * Catches the Canvas itself failing (the WebGL renderer cannot be created).
 * The canvas renders in its own pooled root, so no boundary on the host page
 * sees that error; this one reports it to the scene that owns the canvas. A new
 * attempt (another room, or another scene taking the canvas) mounts it again.
 */
class CanvasBoundary extends Component<CanvasBoundaryProps, CanvasBoundaryState> {
  override state: CanvasBoundaryState = { failed: false, attempt: null };

  static getDerivedStateFromError(): Partial<CanvasBoundaryState> {
    return { failed: true };
  }

  static getDerivedStateFromProps(
    props: CanvasBoundaryProps,
    state: CanvasBoundaryState,
  ): Partial<CanvasBoundaryState> | null {
    if (props.attempt === null || props.attempt === state.attempt) return null;
    return { failed: false, attempt: props.attempt };
  }

  override componentDidCatch(error: unknown): void {
    console.error('[rooms-3d] the 3D renderer failed', error);
    const { roomKey, onError } = this.props;
    if (roomKey !== null) onError?.(roomKey, 'renderer');
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

type RoomResource = { dispose: () => void };

function collectSceneResources(scene: ThreeScene): Set<RoomResource> {
  const resources = new Set<RoomResource>();
  // `material.dispose()` leaves its maps on the GPU, so they are tracked too.
  const addMaterial = (material: RoomResource) => {
    if (resources.has(material)) return;
    resources.add(material);
    for (const value of Object.values(material as unknown as Record<string, unknown>)) {
      const tex = value as {
        isTexture?: boolean;
        userData?: { sharedLoaderCache?: boolean };
      } | null;
      if (tex?.isTexture && !tex.userData?.sharedLoaderCache) {
        resources.add(value as RoomResource);
      }
    }
  };
  scene.traverse((object) => {
    const renderable = object as typeof object & {
      geometry?: RoomResource;
      material?: RoomResource | RoomResource[];
    };
    if (renderable.geometry) resources.add(renderable.geometry);
    if (Array.isArray(renderable.material)) {
      for (const material of renderable.material) addMaterial(material);
    } else if (renderable.material) {
      addMaterial(renderable.material);
    }
  });
  return resources;
}

function RoomCanvasContent({
  room,
  palace,
  rooms,
  active,
  focusObject,
  retryCount,
  onReady,
  onError,
  onResourcesReady,
}: SceneProps & { onResourcesReady: (scene: ThreeScene | null) => void }) {
  const roomKey = `${palace.id}:${room.id}`;
  return (
    <RoomLoadBoundary
      key={`${roomKey}|${retryCount}`}
      roomKey={roomKey}
      onError={onError}
      onResourcesReady={onResourcesReady}
    >
      <RoomStage
        room={room}
        palace={palace}
        rooms={rooms}
        active={active}
        focusObject={focusObject}
        onReady={onReady}
        onResourcesReady={onResourcesReady}
      />
    </RoomLoadBoundary>
  );
}

function RoomStage({
  room,
  palace,
  rooms,
  active,
  focusObject,
  onReady,
  onResourcesReady,
}: Pick<SceneProps, 'room' | 'palace' | 'rooms' | 'active' | 'focusObject' | 'onReady'> & {
  onResourcesReady: (scene: ThreeScene) => void;
}) {
  const roomKey = `${palace.id}:${room.id}`;
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, readReducedMotion, () => true);
  const authoredRoom = rooms.authored?.[roomKey];
  const placement = useMemo(() => placementFor(palace, room.id), [palace, room.id]);
  const KitRoom = rooms.kits[room.archetype];
  const AuthoredRoom = authoredRoom?.component;
  // The furnished room is thousands of meshes. Toggling the inspect camera or the
  // page's visibility re-renders this stage, and must not re-render all of them.
  const roomContent = useMemo(
    () =>
      AuthoredRoom ? (
        <AuthoredRoom key={roomKey} color={room.color} placement={placement} />
      ) : (
        <KitRoom key={roomKey} room={room} palaceId={palace.id} placement={placement} />
      ),
    [AuthoredRoom, KitRoom, roomKey, room, palace.id, placement],
  );
  // 1.6 room-widths out fills the wide stage with the room; the old 1.75 left a
  // 3.7 m bay floating in the middle of a 1400 px viewport.
  const distance = Math.max(
    CAMERA_FLOOR,
    Math.max(placement.size.width, placement.size.depth) * CAMERA_REACH,
  );
  // Authored cameras were framed for the original 3.7 m bay; never sit closer than
  // the kit framing for the room's actual size.
  const camera: [number, number, number] = authoredRoom
    ? [
        authoredRoom.camera[0],
        Math.max(authoredRoom.camera[1], cameraHeight(distance)),
        Math.max(authoredRoom.camera[2], distance),
      ]
    : [0, cameraHeight(distance), distance];
  const background = palace.atmosphere.background;
  const daylight = daylightColors(palace.atmosphere.daylight);
  const [fogNear, fogFar] = roomHaze(camera[2]);
  // Anchors move only while the scene is on screen and motion is welcome.
  const motion = active && !reducedMotion;
  return (
    <>
      <color attach="background" args={[background]} />
      <fog attach="fog" args={[background, fogNear, fogFar]} />
      <ambientLight intensity={ROOM_AMBIENT} />
      <hemisphereLight
        color={daylight.sky}
        groundColor={daylight.ground}
        intensity={ROOM_SKY_INTENSITY}
      />
      <KeyLight color={daylight.key} />
      <directionalLight
        position={[-5, 4, -3]}
        intensity={ROOM_FILL_INTENSITY}
        color={daylight.fill}
      />
      <Suspense fallback={null}>
        <RoomMotionContext.Provider value={motion}>{roomContent}</RoomMotionContext.Provider>
        <RoomCamera
          roomKey={roomKey}
          position={camera}
          focusObject={focusObject}
          minDistance={Math.max(
            authoredRoom?.minDistance ?? CAMERA_CLOSE,
            closestCameraDistance(placement.size.depth),
          )}
          maxDistance={Math.max(authoredRoom?.maxDistance ?? 0, distance * 1.4)}
          azimuthLimit={Math.min(authoredRoom?.azimuthLimit ?? CAMERA_AZIMUTH, CAMERA_AZIMUTH)}
        />
        <SceneReady roomKey={roomKey} onReady={onReady} onResourcesReady={onResourcesReady} />
      </Suspense>
    </>
  );
}

function ClearSceneResources({ present, clear }: { present: boolean; clear: () => void }) {
  useEffect(() => {
    if (!present) clear();
  }, [present, clear]);
  return null;
}

function PooledCanvas({ scene }: { scene: SceneProps | null }) {
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<SceneProps | null>(scene);
  sceneRef.current = scene;
  const contextCleanupRef = useRef<(() => void) | null>(null);
  const resourcesRef = useRef<Set<RoomResource>>(new Set());
  const reconcileResources = useCallback((currentScene: ThreeScene | null) => {
    const current = currentScene ? collectSceneResources(currentScene) : new Set<RoomResource>();
    for (const resource of resourcesRef.current) {
      if (!current.has(resource)) resource.dispose();
    }
    resourcesRef.current = current;
    pruneUnusedRoomPrimitiveCaches(current);
  }, []);
  const clearResources = useCallback(() => reconcileResources(null), [reconcileResources]);
  useEffect(
    () => () => {
      contextCleanupRef.current?.();
      contextCleanupRef.current = null;
      clearResources();
      rendererRef.current?.dispose();
    },
    [clearResources],
  );

  return (
    <CanvasBoundary
      roomKey={scene ? `${scene.palace.id}:${scene.room.id}` : null}
      attempt={scene?.attempt ?? null}
      onError={scene?.onError ?? null}
    >
      <Canvas
        shadows="percentage"
        frameloop="demand"
        camera={{ position: [0, 3.4, 6.8], fov: 39 }}
        dpr={[1, 1.7]}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.NeutralToneMapping,
          toneMappingExposure: ROOM_EXPOSURE,
        }}
        onCreated={({ gl, invalidate }) => {
          rendererRef.current = gl;
          contextCleanupRef.current?.();
          const canvas = gl.domElement;
          const handleContextLost = (event: Event) => {
            event.preventDefault();
            const current = sceneRef.current;
            if (current?.onError) {
              current.onError(`${current.palace.id}:${current.room.id}`, 'renderer');
            }
          };
          const handleContextRestored = () => {
            invalidate();
          };
          canvas.addEventListener('webglcontextlost', handleContextLost);
          canvas.addEventListener('webglcontextrestored', handleContextRestored);
          contextCleanupRef.current = () => {
            canvas.removeEventListener('webglcontextlost', handleContextLost);
            canvas.removeEventListener('webglcontextrestored', handleContextRestored);
          };
        }}
      >
        <ClearSceneResources present={scene !== null} clear={clearResources} />
        {scene ? <RoomCanvasContent {...scene} onResourcesReady={reconcileResources} /> : null}
      </Canvas>
    </CanvasBoundary>
  );
}

type CanvasPool = { container: HTMLDivElement; root: Root; owner: symbol | null };
let canvasPool: CanvasPool | null = null;

function getCanvasPool(): CanvasPool {
  if (!canvasPool) {
    const element = document.createElement('div');
    canvasPool = { container: element, root: createRoot(element), owner: null };
  }
  return canvasPool;
}

const hot = (import.meta as { hot?: { dispose(cb: () => void): void } }).hot;
if (hot) {
  hot.dispose(() => {
    canvasPool?.root.unmount();
    canvasPool = null;
  });
}

export type RoomSceneProps = {
  room: Room;
  palace: Palace;
  rooms: RoomSceneRooms;
  /** Whether anchors may move: the host decides when its scene is on screen. */
  active: boolean;
  classNames: RoomSceneClassNames;
  /** What the host still offers when the renderer fails, after "This device could not draw the 3D room." */
  rendererFallback?: string | undefined;
  /** Called with `${palace.id}:${room.id}` each time a room has rendered. */
  onReady?: ((roomKey: string) => void) | undefined;
};

/**
 * One 3D room in the shared pooled canvas. Every host reuses one WebGL context
 * across visits, because Chrome retains lost contexts after teardown.
 */
export function RoomScene({
  room,
  palace,
  rooms,
  active,
  classNames,
  rendererFallback,
  onReady,
}: RoomSceneProps) {
  const roomKey = `${palace.id}:${room.id}`;
  const sceneId = useId();
  const [readyRoomKey, setReadyRoomKey] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ key: string; failure: SceneFailure } | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [focusedRoomKey, setFocusedRoomKey] = useState<string | null>(null);
  const focusObject = focusedRoomKey === roomKey;
  useEffect(() => setFocusedRoomKey(null), [roomKey]);
  const owner = useRef(Symbol('rooms-3d'));
  const attachedHostRef = useRef<HTMLDivElement | null>(null);
  const handleReady = useCallback(
    (key: string) => {
      if (canvasPool?.owner !== owner.current) return;
      setReadyRoomKey(key);
      // A later successful load of a room that failed before must clear its error.
      setFailure((current) => (current?.key === key ? null : current));
      onReady?.(key);
    },
    [onReady],
  );
  const handleError = useCallback((key: string, kind: SceneFailure) => {
    if (canvasPool?.owner === owner.current) setFailure({ key, failure: kind });
  }, []);
  const canvasRootClass = classNames.canvasRoot;
  const attachCanvas = useCallback(
    (host: HTMLDivElement | null) => {
      attachedHostRef.current = host;
      const pool = host ? getCanvasPool() : canvasPool;
      if (!pool) return;
      if (host) {
        pool.owner = owner.current;
        pool.container.className = canvasRootClass;
        host.appendChild(pool.container);
      } else if (pool.owner === owner.current) {
        pool.container.remove();
      }
    },
    [canvasRootClass],
  );

  useLayoutEffect(() => {
    if (!attachedHostRef.current) return;
    const pool = getCanvasPool();
    // Do not let an outgoing scene's prop update steal the canvas from a newer mount.
    if (pool.owner !== null && pool.owner !== owner.current) return;
    pool.owner = owner.current;
    pool.root.render(
      <PooledCanvas
        scene={{
          room,
          palace,
          rooms,
          active,
          focusObject,
          attempt: `${sceneId}|${palace.id}:${room.id}|${retryCount}`,
          retryCount,
          onReady: handleReady,
          onError: handleError,
        }}
      />,
    );
  }, [room, palace, rooms, active, focusObject, sceneId, retryCount, handleReady, handleError]);

  useLayoutEffect(
    () => () => {
      const pool = canvasPool;
      if (pool?.owner === owner.current) {
        pool.root.render(<PooledCanvas scene={null} />);
        pool.owner = null;
      }
    },
    [],
  );

  const failed = failure?.key === roomKey ? failure.failure : null;
  return (
    <div className={classNames.host} ref={attachCanvas} data-retry={retryCount}>
      <button
        tabIndex={readyRoomKey !== roomKey ? -1 : 0}
        className={classNames.focusButton}
        type="button"
        aria-pressed={focusObject}
        disabled={readyRoomKey !== roomKey}
        onClick={() => setFocusedRoomKey(focusObject ? null : roomKey)}
      >
        {focusObject ? 'See whole room' : 'Inspect memory object'}
      </button>
      {failed ? (
        <div className={classNames.status} role="alert">
          <span>
            {failed === 'renderer'
              ? [RENDERER_FAILED, rendererFallback].filter(Boolean).join(' ')
              : ROOM_LOAD_FAILED}
          </span>
          {failed === 'room' ? (
            <button
              tabIndex={0}
              type="button"
              className="ml-2 underline"
              onClick={() => {
                setFailure(null);
                setRetryCount((n) => n + 1);
              }}
            >
              Try again
            </button>
          ) : null}
        </div>
      ) : readyRoomKey !== roomKey ? (
        <div className={classNames.status} role="status">
          Preparing the room…
        </div>
      ) : null}
    </div>
  );
}
