/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import type { KitRoomPreviewProps } from './kitRooms';
import {
  CAMERA_CLOSE,
  RoomScene,
  cameraHeight,
  closestCameraDistance,
  type RoomSceneClassNames,
  type RoomSceneRooms,
} from './RoomScene';
import { PALACES } from './rooms';

const scene = vi.hoisted(() => ({ failRenderer: false }));

vi.mock('@react-three/fiber', async () => {
  const React = await import('react');
  return {
    Canvas: ({ children }: { children: React.ReactNode }) => {
      if (scene.failRenderer) throw new Error('Error creating WebGL context.');
      return React.createElement('div', { 'data-testid': 'canvas' }, children);
    },
    useThree: () => ({
      camera: { position: { set: () => {} }, zoom: 1, updateProjectionMatrix: () => {} },
      invalidate: () => {},
      scene: { traverse: () => {} },
      gl: { domElement: null },
    }),
  };
});
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null }));

const KitRoom: ComponentType<KitRoomPreviewProps> = () => null;
const ROOMS: RoomSceneRooms = {
  kits: new Proxy({}, { get: () => KitRoom }) as RoomSceneRooms['kits'],
};
const CLASSES: RoomSceneClassNames = {
  canvasRoot: 'test-canvas-root',
  host: 'test-host',
  focusButton: 'test-focus',
  status: 'test-status',
};

const city = PALACES.find((palace) => palace.id === 'big-o-city')!;
const [first, second] = city.rooms;

function scene3d(room = first!, props: { rendererFallback?: string; onReady?: () => void } = {}) {
  return (
    <RoomScene room={room} palace={city} rooms={ROOMS} active classNames={CLASSES} {...props} />
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  scene.failRenderer = false;
});

describe('room camera', () => {
  it('stops scroll-zoom at 3.2 m and further out when the room is deeper', () => {
    expect(closestCameraDistance(4.3)).toBe(CAMERA_CLOSE);
    expect(closestCameraDistance(5.5)).toBeGreaterThan(CAMERA_CLOSE);
  });

  it('raises the eye as a larger room pushes the camera back', () => {
    expect(cameraHeight(6.8)).toBe(3.4);
    expect(cameraHeight(10)).toBeGreaterThan(3.4);
    expect(cameraHeight(4)).toBe(3.4);
  });
});

describe('RoomScene host', () => {
  it("draws in the host's classes and reports each rendered room", () => {
    const onReady = vi.fn();
    render(scene3d(first, { onReady }));
    expect(screen.getByTestId('canvas').closest('.test-canvas-root')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Inspect memory object' }).className).toBe(
      'test-focus',
    );
    expect(onReady).toHaveBeenCalledWith(`${city.id}:${first!.id}`);
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('RoomScene when the WebGL renderer fails', () => {
  it("shows the device notice with the host's fallback instead of preparing forever", () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    scene.failRenderer = true;
    const onReady = vi.fn();
    render(scene3d(first, { onReady, rendererFallback: 'The district guide is still available.' }));
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe(
      'This device could not draw the 3D room. The district guide is still available.',
    );
    expect(alert.className).toBe('test-status');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByTestId('canvas')).toBeNull();
    expect(screen.getByRole('button', { name: 'Inspect memory object' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(onReady).not.toHaveBeenCalled();
    expect(errors).toHaveBeenCalledWith('[rooms-3d] the 3D renderer failed', expect.any(Error));
  });

  it('keeps the notice for the same room and tries the renderer again for another room', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    scene.failRenderer = true;
    const onReady = vi.fn();
    const { rerender } = render(scene3d(first, { onReady }));
    expect(screen.getByRole('alert').textContent).toBe('This device could not draw the 3D room.');

    scene.failRenderer = false;
    rerender(scene3d(first, { onReady }));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByTestId('canvas')).toBeNull();

    rerender(scene3d(second, { onReady }));
    expect(screen.getByTestId('canvas')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onReady).toHaveBeenCalledWith(`${city.id}:${second!.id}`);
  });

  it('tries again when another scene takes the canvas', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    scene.failRenderer = true;
    const { unmount } = render(scene3d(first));
    expect(screen.getByRole('alert')).toBeTruthy();
    unmount();

    scene.failRenderer = false;
    render(scene3d(first));
    expect(screen.getByTestId('canvas')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('RoomScene when a room fails to load', () => {
  it('remounts the room load boundary when clicking Try again', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let failRoom = true;
    const FlakyKit: ComponentType<KitRoomPreviewProps> = () => {
      if (failRoom) throw new Error('chunk failed');
      return null;
    };
    const flakyRooms: RoomSceneRooms = {
      kits: new Proxy({}, { get: () => FlakyKit }) as RoomSceneRooms['kits'],
    };
    const onReady = vi.fn();
    render(
      <RoomScene
        room={first!}
        palace={city}
        rooms={flakyRooms}
        active
        classNames={CLASSES}
        onReady={onReady}
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain('This room could not be loaded.');
    expect(onReady).not.toHaveBeenCalled();

    failRoom = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onReady).toHaveBeenCalledWith(`${city.id}:${first!.id}`);
  });
});
