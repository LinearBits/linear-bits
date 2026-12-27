/** @vitest-environment happy-dom */
import { catalogAssetUrl } from '@linearbits/shared/assets';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { registerMemoryLanguageHosts } from '@/shell/routing/registerMemoryLanguageHosts';
import { MindMapMemorySceneButton } from './MindMapMemorySceneButton';
import { getMindMapMemoryScene } from './mindMapMemoryScenes';

const preloadKey = vi.hoisted(() => vi.fn());

vi.mock('@/surfaces/learning/learn/memory-room/MemoryRoomExpandedKey', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('@/surfaces/learning/learn/memory-room/MemoryRoomExpandedKey')
    >();
  return {
    ...actual,
    preloadMemoryRoomExpandedKey: () => {
      preloadKey();
      actual.preloadMemoryRoomExpandedKey();
    },
  };
});

const arraysSweepSrc = catalogAssetUrl('mind-map-memory/realistic/arrays__sweep.webp');

describe('MindMapMemorySceneButton', () => {
  // The expanded key's decoder is registered by the app root.
  beforeEach(() => registerMemoryLanguageHosts(currentAppRuntime()));

  afterEach(() => {
    cleanup();
    preloadKey.mockClear();
  });

  it('does not render without a scene', () => {
    render(<MindMapMemorySceneButton tabId="arrays" branchId="missing" branchTitle="Missing" />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders for a branch with an authored scene', () => {
    render(
      <MindMapMemorySceneButton
        tabId="arrays"
        branchId="sweep"
        branchTitle="Running state & read/write"
      />,
    );
    expect(
      screen.getByRole('button', { name: /Open memory scene for Running state/i }),
    ).toBeTruthy();
  });

  it('opens the photoreal dialog and closes via Escape and scrim', async () => {
    const scene = getMindMapMemoryScene('arrays', 'sweep')!;
    render(
      <MindMapMemorySceneButton
        tabId="arrays"
        branchId="sweep"
        branchTitle="Running state & read/write"
      />,
    );

    const trigger = screen.getByRole('button', {
      name: 'Open memory scene for Running state & read/write',
    });
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog', { name: scene.sceneName });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('data-atlas-tone')).toBe(scene.accent);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(scene.room)).toBeTruthy();
    expect(screen.getByText(scene.cast)).toBeTruthy();
    expect(screen.getByText(scene.recall)).toBeTruthy();
    expect(screen.getByText(scene.spotCue)).toBeTruthy();
    expect(screen.getByText(scene.moveCue)).toBeTruthy();
    expect(
      dialog
        .querySelector('img[data-mind-map-memory-realistic="arrays__sweep"]')
        ?.getAttribute('src'),
    ).toBe(arraysSweepSrc);
    expect(dialog.querySelector('.mind-map-memory-scene__art [data-content-mark]')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close memory scene' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.pointerDown(screen.getByTestId('mind-map-memory-scene-dialog'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('uses the shared modal shell with expand and computer-fullscreen controls', async () => {
    const scene = getMindMapMemoryScene('arrays', 'sweep')!;
    render(
      <MindMapMemorySceneButton
        tabId="arrays"
        branchId="sweep"
        branchTitle="Running state & read/write"
      />,
    );
    expect(preloadKey).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Open memory scene for Running state & read/write' }),
    );

    const dialog = await screen.findByRole('dialog', { name: scene.sceneName });
    const scrim = screen.getByTestId('mind-map-memory-scene-dialog');
    expect(scrim.getAttribute('data-shell-variant')).toBe('dialog');
    expect(scrim.getAttribute('data-shell-mode')).toBe('modal');
    expect(dialog.getAttribute('data-presentation')).toBe('compact');
    expect(
      screen.getByRole('button', { name: 'Use computer fullscreen' }).getAttribute('aria-pressed'),
    ).toBe('false');

    // The key is not part of the compact dialog, but opening starts fetching it,
    // so Expand does not wait on the network and reflow the dialog.
    expect(screen.queryByText('Scene clues not authored for this plate yet')).toBeNull();
    expect(preloadKey).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Expand memory room' }));

    expect(dialog.getAttribute('data-presentation')).toBe('expanded');
    expect(screen.getByRole('button', { name: 'Return memory room to compact view' })).toBeTruthy();
    // The key's code is imported on demand, which a busy machine does slowly.
    expect(
      await screen.findByText(
        'Scene clues not authored for this plate yet',
        {},
        { timeout: 15_000 },
      ),
    ).toBeTruthy();
  }, 30_000);

  it('swaps a failed photoreal load for the scene-name fallback', async () => {
    const scene = getMindMapMemoryScene('arrays', 'sweep')!;
    render(
      <MindMapMemorySceneButton
        tabId="arrays"
        branchId="sweep"
        branchTitle="Running state & read/write"
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Open memory scene for Running state & read/write' }),
    );

    const dialog = await screen.findByRole('dialog', { name: scene.sceneName });
    fireEvent.error(dialog.querySelector('img[data-mind-map-memory-realistic="arrays__sweep"]')!);
    expect(dialog.querySelector('img')).toBeNull();
    expect(dialog.querySelector('[data-content-mark]')).toBeNull();
    const fallback = screen.getByRole('img', {
      name: `${scene.sceneName}: ${scene.cast} in the ${scene.room}.`,
    });
    expect(fallback.textContent).toBe(scene.sceneName);
  });
});
