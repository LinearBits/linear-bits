/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { recordEngagement } from '@/lib/analytics/engagement';
import { PALACES } from '@linearbits/rooms-3d/rooms';
import {
  CAMERA_CLOSE,
  CAMERA_FLOOR,
  CAMERA_REACH,
  closestCameraDistance,
  cameraHeight,
} from '@linearbits/rooms-3d/RoomScene';
import { RoomScene } from './RoomScene';

const NEAR = Math.max(CAMERA_FLOOR, 4 * CAMERA_REACH);
const FAR = Math.max(CAMERA_FLOOR, 8 * CAMERA_REACH);

const metrics = vi.hoisted(() => ({
  camera: {
    zoom: 1,
    position: { set: vi.fn() },
    lookAt: vi.fn(),
    updateProjectionMatrix: vi.fn(),
  },
  controls: {
    target: { set: vi.fn() },
    update: vi.fn(),
    getAzimuthalAngle: () => 0,
    getPolarAngle: () => 1,
    setAzimuthalAngle: vi.fn(),
    setPolarAngle: vi.fn(),
    dollyIn: vi.fn(),
    dollyOut: vi.fn(),
  },
  canvasElement: null as HTMLCanvasElement | null,
  motion: [] as boolean[],
  invalidate: vi.fn(),
  scene: { traverse: vi.fn() },
  sceneObjects: [] as Array<{
    geometry?: { dispose: () => void };
    material?: { dispose: () => void };
  }>,
  renderer: { dispose: vi.fn(), domElement: new EventTarget() },
  suspendRoom: false,
  failRoom: false,
  failRenderer: false,
  pendingRoom: new Promise<never>(() => {}),
  kitRenders: 0,
}));

vi.mock('@react-three/fiber', async () => {
  const React = await import('react');
  return {
    Canvas: ({
      children,
      frameloop,
      onCreated,
    }: {
      children: React.ReactNode;
      frameloop?: string;
      onCreated?: (state: { gl: typeof metrics.renderer }) => void;
    }) => {
      if (metrics.failRenderer) throw new Error('Error creating WebGL context.');
      onCreated?.({ gl: metrics.renderer });
      return React.createElement(
        'div',
        { 'data-testid': 'canvas', 'data-frameloop': frameloop },
        children,
      );
    },
    useThree: () => ({
      camera: metrics.camera,
      invalidate: metrics.invalidate,
      scene: metrics.scene,
      gl: { domElement: metrics.canvasElement },
    }),
  };
});
vi.mock('@react-three/drei', async () => {
  const React = await import('react');
  return {
    Html: ({ children }: { children: React.ReactNode }) =>
      React.createElement('div', null, children),
    OrbitControls: React.forwardRef((_props, ref) => {
      React.useImperativeHandle(ref, () => metrics.controls);
      return null;
    }),
  };
});
vi.mock('@/lib/analytics/engagement', () => ({ recordEngagement: vi.fn() }));
vi.mock('./rooms/index', () => ({ AUTHORED_ROOMS: {} }));
vi.mock('./rooms/kitRooms', async () => {
  const React = await import('react');
  const { RoomMotionContext } = await import('@linearbits/rooms-3d/shared/useActiveFrame');
  // A context reader of its own, so a motion change never re-renders the kit.
  const MotionProbe = () => {
    metrics.motion.push(React.useContext(RoomMotionContext));
    return null;
  };
  const KitRoom = () => {
    metrics.kitRenders += 1;
    if (metrics.suspendRoom) throw metrics.pendingRoom;
    if (metrics.failRoom) throw new Error('chunk failed to load');
    return React.createElement(MotionProbe);
  };
  return { KIT_ROOMS: new Proxy({}, { get: () => KitRoom }) };
});
vi.mock('@linearbits/rooms-3d/shared/placement', () => ({
  placementFor: (_palace: unknown, roomId: string) => ({
    size: { width: roomId === 'two-pointers' ? 4 : 8, depth: 4 },
  }),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  metrics.canvasElement = null;
  metrics.motion = [];
  metrics.scene.traverse.mockReset();
  metrics.sceneObjects = [];
  metrics.suspendRoom = false;
  metrics.failRoom = false;
  metrics.failRenderer = false;
});

describe('room camera approach', () => {
  it('stops scroll-zoom at 3.2 m and further out when the room is deeper', () => {
    expect(closestCameraDistance(4.3)).toBe(3.2);
    expect(closestCameraDistance(5.5)).toBeGreaterThan(3.2);
  });
});

describe('RoomScene renderer lifecycle', () => {
  it('keeps one canvas while resetting the camera for each selected room', () => {
    const palace = PALACES.find((item) => item.id === 'algorithms-house')!;
    const first = palace.rooms.find((item) => item.id === 'two-pointers')!;
    const second = palace.rooms.find((item) => item.id === 'sliding-window')!;
    const { rerender } = render(<RoomScene palace={palace} room={first} active />);
    const canvas = screen.getByTestId('canvas');
    expect(metrics.camera.position.set).toHaveBeenLastCalledWith(0, cameraHeight(NEAR), NEAR);

    rerender(<RoomScene palace={palace} room={second} active />);
    expect(screen.getByTestId('canvas')).toBe(canvas);
    expect(metrics.camera.position.set).toHaveBeenLastCalledWith(0, cameraHeight(FAR), FAR);
    expect(metrics.controls.target.set).toHaveBeenLastCalledWith(0, 1, 0);
    expect(metrics.controls.update).toHaveBeenCalledTimes(2);
  });

  it('moves in to inspect the cue and resets the camera when the room changes', () => {
    const palace = PALACES.find((item) => item.id === 'algorithms-house')!;
    const first = palace.rooms.find((item) => item.id === 'two-pointers')!;
    const second = palace.rooms.find((item) => item.id === 'sliding-window')!;
    const { rerender } = render(<RoomScene palace={palace} room={first} active />);

    fireEvent.click(screen.getByRole('button', { name: 'Inspect memory object' }));
    expect(metrics.camera.position.set).toHaveBeenLastCalledWith(0, 2.6, CAMERA_CLOSE);
    expect(metrics.camera.zoom).toBe(1.65);
    expect(metrics.controls.target.set).toHaveBeenLastCalledWith(0, 0.65, 0);

    rerender(<RoomScene palace={palace} room={second} active />);
    expect(screen.getByRole('button', { name: 'Inspect memory object' })).toBeTruthy();
    expect(metrics.camera.position.set).toHaveBeenLastCalledWith(0, cameraHeight(FAR), FAR);
    expect(metrics.camera.zoom).toBe(1);

    rerender(<RoomScene palace={palace} room={first} active />);
    expect(screen.getByRole('button', { name: 'Inspect memory object' })).toBeTruthy();
    expect(metrics.camera.position.set).toHaveBeenLastCalledWith(0, cameraHeight(NEAR), NEAR);
  });

  it('does not re-render the furnished room when only visibility or inspect focus changes', () => {
    const palace = PALACES.find((item) => item.id === 'algorithms-house')!;
    const room = palace.rooms[0]!;
    const { rerender } = render(<RoomScene palace={palace} room={room} active />);
    const renders = metrics.kitRenders;
    rerender(<RoomScene palace={palace} room={room} active={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Inspect memory object' }));
    expect(metrics.kitRenders).toBe(renders);
  });

  it('keeps static rooms demand driven', () => {
    vi.useFakeTimers();
    const palace = PALACES.find((item) => item.id === 'algorithms-house')!;
    const room = palace.rooms[0]!;
    const { unmount } = render(<RoomScene palace={palace} room={room} active />);
    const initialFrames = metrics.invalidate.mock.calls.length;
    act(() => vi.advanceTimersByTime(105));
    expect(metrics.invalidate).toHaveBeenCalledTimes(initialFrames);
    unmount();
  });

  it('reattaches the same renderer when the route remounts', () => {
    const palace = PALACES.find((item) => item.id === 'algorithms-house')!;
    const { unmount } = render(<RoomScene palace={palace} room={palace.rooms[0]!} active />);
    const canvas = screen.getByTestId('canvas');
    expect(metrics.renderer.dispose).not.toHaveBeenCalled();
    unmount();
    expect(screen.queryByTestId('canvas')).toBeNull();
    expect(canvas.getAttribute('data-frameloop')).toBe('demand');
    expect(canvas.querySelector('ambientlight')).toBeNull();
    render(<RoomScene palace={palace} room={palace.rooms[0]!} active />);
    expect(screen.getByTestId('canvas')).toBe(canvas);
    expect(metrics.renderer.dispose).not.toHaveBeenCalled();
  });

  it('disposes old room resources while keeping those used by the next room', () => {
    const palace = PALACES.find((item) => item.id === 'algorithms-house')!;
    const oldGeometry = { dispose: vi.fn() };
    const newGeometry = { dispose: vi.fn() };
    const sharedMaterial = { dispose: vi.fn() };
    metrics.scene.traverse.mockImplementation((visit) => {
      for (const object of metrics.sceneObjects) visit(object);
    });
    metrics.sceneObjects = [{ geometry: oldGeometry, material: sharedMaterial }];

    const { rerender, unmount } = render(
      <RoomScene palace={palace} room={palace.rooms[0]!} active />,
    );
    expect(oldGeometry.dispose).not.toHaveBeenCalled();

    metrics.sceneObjects = [{ geometry: newGeometry, material: sharedMaterial }];
    rerender(<RoomScene palace={palace} room={palace.rooms[1]!} active />);
    expect(oldGeometry.dispose).toHaveBeenCalledOnce();
    expect(sharedMaterial.dispose).not.toHaveBeenCalled();

    unmount();
    expect(newGeometry.dispose).toHaveBeenCalledOnce();
    expect(sharedMaterial.dispose).toHaveBeenCalledOnce();
  });

  it('disposes the textures of materials the next room no longer uses', () => {
    const palace = PALACES.find((item) => item.id === 'algorithms-house')!;
    const portrait = { isTexture: true, dispose: vi.fn() };
    const keptMap = { isTexture: true, dispose: vi.fn() };
    const keptMaterial = { dispose: vi.fn(), map: keptMap };
    metrics.scene.traverse.mockImplementation((visit) => {
      for (const object of metrics.sceneObjects) visit(object);
    });
    metrics.sceneObjects = [
      { material: { dispose: vi.fn(), map: portrait } as { dispose: () => void } },
      { material: keptMaterial },
    ];

    const { rerender, unmount } = render(
      <RoomScene palace={palace} room={palace.rooms[0]!} active />,
    );
    metrics.sceneObjects = [{ material: keptMaterial }];
    rerender(<RoomScene palace={palace} room={palace.rooms[1]!} active />);
    expect(portrait.dispose).toHaveBeenCalledOnce();
    expect(keptMap.dispose).not.toHaveBeenCalled();

    unmount();
    expect(keptMap.dispose).toHaveBeenCalledOnce();
  });

  it('shows loading status outside the canvas while a room suspends', () => {
    const palace = PALACES.find((item) => item.id === 'algorithms-house')!;
    const room = palace.rooms[0]!;
    metrics.suspendRoom = true;
    render(<RoomScene palace={palace} room={room} active />);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('Preparing the room…');
    expect(status.parentElement?.className).toBe('rooms-studio__canvas-host');
  });

  it('reports a room that fails to load instead of preparing it forever', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const palace = PALACES.find((item) => item.id === 'algorithms-house')!;
    const room = palace.rooms[0]!;
    metrics.failRoom = true;
    render(<RoomScene palace={palace} room={room} active />);
    expect(screen.getByRole('alert').textContent).toContain('This room could not be loaded.');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByTestId('canvas')).toBeTruthy();
    errors.mockRestore();
  });

  it('records a 3D activation only for a room that rendered', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const palace = PALACES.find((item) => item.id === 'algorithms-house')!;
    metrics.failRoom = true;
    const { rerender } = render(<RoomScene palace={palace} room={palace.rooms[0]!} active />);
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(recordEngagement).not.toHaveBeenCalled();

    metrics.failRoom = false;
    rerender(<RoomScene palace={palace} room={palace.rooms[1]!} active />);
    expect(recordEngagement).toHaveBeenCalledTimes(1);
    expect(recordEngagement).toHaveBeenCalledWith(
      'room_3d_activated',
      expect.objectContaining({ roomId: palace.rooms[1]!.id, contentId: palace.id }),
    );
    errors.mockRestore();
  });

  it("tells the learner the device cannot draw the room, with the studio's fallback, and retries on another room", () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const palace = PALACES.find((item) => item.id === 'algorithms-house')!;
    metrics.failRenderer = true;
    const { rerender } = render(
      <RoomScene
        palace={palace}
        room={palace.rooms[0]!}
        active
        rendererFallback="The room guide is ready below."
      />,
    );
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe(
      'This device could not draw the 3D room. The room guide is ready below.',
    );
    expect(alert.className).toBe('rooms-studio__scene-loading');
    expect(screen.queryByRole('status')).toBeNull();
    expect(recordEngagement).not.toHaveBeenCalled();

    metrics.failRenderer = false;
    rerender(<RoomScene palace={palace} room={palace.rooms[1]!} active />);
    expect(screen.getByTestId('canvas')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(recordEngagement).toHaveBeenCalledWith(
      'room_3d_activated',
      expect.objectContaining({ roomId: palace.rooms[1]!.id, contentId: palace.id }),
    );
    errors.mockRestore();
  });

  it('clears the failure once the same room later loads', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const palace = PALACES.find((item) => item.id === 'algorithms-house')!;
    metrics.failRoom = true;
    const { rerender } = render(<RoomScene palace={palace} room={palace.rooms[0]!} active />);
    expect(screen.getByRole('alert').textContent).toContain('This room could not be loaded.');
    metrics.failRoom = false;
    rerender(<RoomScene palace={palace} room={palace.rooms[1]!} active />);
    rerender(<RoomScene palace={palace} room={palace.rooms[0]!} active />);
    expect(screen.queryByRole('alert')).toBeNull();
    errors.mockRestore();
  });
});

describe('RoomScene motion and keyboard camera', () => {
  const palace = PALACES.find((item) => item.id === 'algorithms-house')!;

  it('lets anchors move only while the scene is active and motion is welcome', () => {
    const { rerender } = render(<RoomScene palace={palace} room={palace.rooms[0]!} active />);
    expect(metrics.motion.at(-1)).toBe(true);
    rerender(<RoomScene palace={palace} room={palace.rooms[0]!} active={false} />);
    expect(metrics.motion.at(-1)).toBe(false);
    cleanup();

    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query === '(prefers-reduced-motion: reduce)',
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    );
    render(<RoomScene palace={palace} room={palace.rooms[1]!} active />);
    expect(metrics.motion.at(-1)).toBe(false);
  });

  it('orbits with Shift+arrows and zooms with +/- from the focused view', () => {
    const canvas = document.createElement('canvas');
    metrics.canvasElement = canvas;
    render(<RoomScene palace={palace} room={palace.rooms[0]!} active />);
    expect(canvas.tabIndex).toBe(0);
    expect(canvas.getAttribute('aria-label')).toMatch(/arrow keys orbit/);

    const plain = new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true });
    canvas.dispatchEvent(plain);
    expect(plain.defaultPrevented).toBe(false);
    expect(metrics.controls.setAzimuthalAngle).not.toHaveBeenCalled();

    const orbit = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      shiftKey: true,
      cancelable: true,
    });
    canvas.dispatchEvent(orbit);
    expect(orbit.defaultPrevented).toBe(true);
    expect(metrics.controls.setAzimuthalAngle).toHaveBeenCalledWith(0.08);

    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: '+', cancelable: true }));
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: '-', cancelable: true }));
    expect(metrics.controls.dollyIn).toHaveBeenCalledOnce();
    expect(metrics.controls.dollyOut).toHaveBeenCalledOnce();
  });
});
