/** @vitest-environment happy-dom */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { catalogAssetUrl } from '@linearbits/shared/assets';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { registerMemoryLanguageHosts } from '@/shell/routing/registerMemoryLanguageHosts';
import { MindMapMemorySceneButton } from './MindMapMemorySceneButton';
import { getMindMapMemoryScene } from './mindMapMemoryScenes';

const SHELL_CSS = readFileSync(
  resolve(__dirname, '../../memory-room/memory-room-dialog-shell.css'),
  'utf8',
);
const SCENE_CSS = readFileSync(resolve(__dirname, './mind-map-memory-scene.css'), 'utf8');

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

  it('keeps short-viewport graphs scenes scrollable in compact, expanded, and re-collapsed views', async () => {
    // Regression: at ~795x486, compact mind-map scenes clipped the lower Move
    // card because `.memory-room-dialog-shell__primary` only enabled
    // `overflow: auto` in expanded mode and `__body` lacked a bounded `1fr` row.
    expect(SHELL_CSS).toMatch(
      /\.memory-room-dialog-shell \{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[^}]*min-height:\s*0;[^}]*overflow:\s*hidden;/,
    );
    expect(SHELL_CSS).toMatch(/\.memory-room-dialog-shell__chrome \{[^}]*flex:\s*0 0 auto;/);
    expect(SHELL_CSS).toMatch(
      /\.memory-room-dialog-shell__body \{[^}]*flex:\s*1 1 auto;[^}]*min-height:\s*0;[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\);/,
    );
    expect(SHELL_CSS).toMatch(
      /\.memory-room-dialog-shell__primary \{[^}]*min-height:\s*0;[^}]*overflow:\s*auto;[^}]*overscroll-behavior:\s*contain;/,
    );
    expect(SCENE_CSS).toMatch(
      /\.mind-map-memory-scene__dialog \{[^}]*max-height:\s*min\(48rem,\s*calc\(100dvh - clamp\(1\.1rem,\s*5vw,\s*4rem\)\)\);/,
    );
    expect(SCENE_CSS).not.toMatch(/\.mind-map-memory-scene__dialog \{[^}]*display:\s*flex;/);
    expect(SCENE_CSS).toMatch(
      /\.memory-room-dialog-shell__scrim\.mind-map-memory-scene__scrim\[data-presentation='expanded'\] \{[^}]*padding:\s*max\(0\.85rem,/,
    );

    const styleEl = document.createElement('style');
    styleEl.textContent = `${SHELL_CSS}\n${SCENE_CSS}`;
    document.head.append(styleEl);

    const prevWidth = window.innerWidth;
    const prevHeight = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 795 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 486 });

    try {
      for (const { branchId, branchTitle, expectedName } of [
        { branchId: 'reach', branchTitle: 'Reach', expectedName: 'Ripple Lantern BFS' },
        { branchId: 'explore', branchTitle: 'Explore', expectedName: 'Depth Ink Trail' },
      ]) {
        const scene = getMindMapMemoryScene('graphs', branchId)!;
        expect(scene.sceneName).toBe(expectedName);

        const view = render(
          <MindMapMemorySceneButton tabId="graphs" branchId={branchId} branchTitle={branchTitle} />,
        );
        fireEvent.click(
          screen.getByRole('button', { name: `Open memory scene for ${branchTitle}` }),
        );

        const dialog = await screen.findByRole('dialog', { name: scene.sceneName });
        const primary = dialog.querySelector('.memory-room-dialog-shell__primary') as HTMLElement;
        const scrollRegion = screen.getByRole('region', {
          name: `${scene.sceneName} scene details`,
        });
        expect(scrollRegion.getAttribute('tabindex')).toBe('0');
        expect(primary.contains(scrollRegion)).toBe(true);
        expect(scrollRegion.textContent).toContain('Move');
        expect(scrollRegion.textContent).toContain(scene.moveCue);

        // Wire short-viewport overflow geometry matching 795x486 (primary 342px tall,
        // scene content 700px tall with the Move card at the bottom).
        let top = 0;
        Object.defineProperty(primary, 'clientHeight', { configurable: true, get: () => 342 });
        Object.defineProperty(primary, 'scrollHeight', { configurable: true, get: () => 700 });
        Object.defineProperty(primary, 'scrollTop', {
          configurable: true,
          get: () => top,
          set: (value: number) => {
            top = Math.max(0, Math.min(358, value));
          },
        });
        primary.scrollBy = ((arg?: ScrollToOptions | number, y?: number) => {
          const delta = typeof arg === 'number' ? (y ?? 0) : (arg?.top ?? 0);
          primary.scrollTop = primary.scrollTop + delta;
        }) as HTMLElement['scrollBy'];

        const closeButton = screen.getByRole('button', { name: 'Close memory scene' });

        const primaryOverflow = () => {
          const style = getComputedStyle(primary);
          return style.overflowY || style.overflow;
        };

        // Compact view: scrollable primary pane reaches the lower Move card via PageDown.
        expect(dialog.getAttribute('data-presentation')).toBe('compact');
        expect(primaryOverflow()).toBe('auto');
        closeButton.focus();
        fireEvent.keyDown(closeButton, { key: 'PageDown' });
        expect(primary.scrollTop).toBeGreaterThan(0);
        fireEvent.keyDown(closeButton, { key: 'PageDown' });
        expect(primary.scrollTop).toBe(358);
        fireEvent.keyDown(closeButton, { key: 'PageUp' });
        expect(primary.scrollTop).toBeLessThan(358);

        // Expanded view: left scene pane remains scrollable and reaches Move.
        primary.scrollTop = 0;
        fireEvent.click(screen.getByRole('button', { name: 'Expand memory room' }));
        expect(dialog.getAttribute('data-presentation')).toBe('expanded');
        expect(primaryOverflow()).toBe('auto');
        const collapseButton = screen.getByRole('button', {
          name: 'Return memory room to compact view',
        });
        collapseButton.focus();
        fireEvent.keyDown(collapseButton, { key: 'PageDown' });
        expect(primary.scrollTop).toBeGreaterThan(0);
        fireEvent.keyDown(collapseButton, { key: 'PageDown' });
        expect(primary.scrollTop).toBe(358);

        // Collapsing back to compact must NOT restore clipping.
        primary.scrollTop = 0;
        fireEvent.click(collapseButton);
        expect(dialog.getAttribute('data-presentation')).toBe('compact');
        expect(primaryOverflow()).toBe('auto');
        closeButton.focus();
        fireEvent.keyDown(closeButton, { key: 'PageDown' });
        expect(primary.scrollTop).toBeGreaterThan(0);
        fireEvent.keyDown(closeButton, { key: 'PageDown' });
        expect(primary.scrollTop).toBe(358);

        fireEvent.click(closeButton);
        expect(screen.queryByRole('dialog')).toBeNull();
        view.unmount();
      }
    } finally {
      styleEl.remove();
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: prevWidth });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: prevHeight });
    }
  });
});
