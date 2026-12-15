/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createRef, lazy, Suspense, useState, type ComponentType } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RoomsStudioContent } from './RoomsStudioContent';
import { SceneBoundary } from './SceneBoundary';

const scene = vi.hoisted(() => ({ broken: true }));
const crash = vi.hoisted(() => vi.fn());

vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: crash }));
vi.mock('./RoomScene', async () => {
  const React = await import('react');
  return {
    RoomScene: ({ room }: { room: { id: string } }) => {
      if (scene.broken) throw new Error('scene exploded');
      return React.createElement('div', { 'data-testid': 'scene', 'data-room': room.id });
    },
  };
});

beforeEach(() => {
  scene.broken = true;
  crash.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as WebGL2RenderingContext);
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-house');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

it('keeps a failed 3D scene inside the viewport and tries it again', async () => {
  render(<RoomsStudioContent />);

  const viewport = screen.getByRole('region', { name: '3D scene of Front hall' });
  const alert = await within(viewport).findByRole('alert');
  expect(alert.textContent).toContain('Could not show the 3D room. The room guide is ready below.');
  expect(crash).toHaveBeenCalledWith(
    expect.any(Error),
    expect.objectContaining({
      where: 'rooms-studio-scene',
      tags: { room: 'algorithms-house:two-pointers' },
    }),
  );
  expect(screen.getByRole('heading', { name: 'Front hall', level: 2 })).toBeTruthy();
  expect(screen.getByRole('group', { name: 'Rooms in route order' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Room guide' })).toBeTruthy();
  expect(document.activeElement).toBe(within(alert).getByRole('button', { name: 'Try again' }));

  scene.broken = false;
  fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

  expect((await screen.findByTestId('scene')).getAttribute('data-room')).toBe('two-pointers');
  expect(within(viewport).queryByRole('alert')).toBeNull();
  expect(document.activeElement).toBe(
    screen.getByRole('heading', { name: 'Front hall', level: 2 }),
  );
});

it('gives the next room a fresh scene after one fails', async () => {
  render(<RoomsStudioContent />);
  await screen.findByRole('alert');

  scene.broken = false;
  fireEvent.click(screen.getByRole('button', { name: 'Next room' }));

  expect((await screen.findByTestId('scene')).getAttribute('data-room')).toBe('sliding-window');
  expect(screen.queryByRole('alert')).toBeNull();
});

it('moves focus to the next room when a step leaves the failed scene from Try again', async () => {
  render(<RoomsStudioContent />);
  const retry = within(await screen.findByRole('alert')).getByRole('button', { name: 'Try again' });
  retry.focus();

  scene.broken = false;
  fireEvent.keyDown(retry, { key: 'ArrowRight' });

  expect((await screen.findByTestId('scene')).getAttribute('data-room')).toBe('sliding-window');
  expect(document.activeElement).toBe(
    screen.getByRole('heading', { name: 'Living room', level: 2 }),
  );
});

it('loads the scene code again for the next room after its import failed', async () => {
  const load = vi
    .fn<() => Promise<{ default: ComponentType }>>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ default: () => <div data-testid="scene" /> });
  function Owner({ roomKey }: { readonly roomKey: string }) {
    const [View, setView] = useState(() => lazy(load));
    return (
      <SceneBoundary
        roomKey={roomKey}
        roomName={roomKey}
        hint="The room guide is ready below."
        focusAfter={createRef<HTMLElement>()}
        onRetry={() => setView(() => lazy(load))}
      >
        <Suspense fallback={null}>
          <View />
        </Suspense>
      </SceneBoundary>
    );
  }

  const page = render(<Owner roomKey="algorithms-house:two-pointers" />);
  await screen.findByRole('alert');
  expect(crash).toHaveBeenCalledTimes(1);

  page.rerender(<Owner roomKey="algorithms-house:sliding-window" />);

  expect(await screen.findByTestId('scene')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(load).toHaveBeenCalledTimes(2);
  expect(crash).toHaveBeenCalledTimes(1);
});
