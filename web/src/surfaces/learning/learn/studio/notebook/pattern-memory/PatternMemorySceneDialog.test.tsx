/** @vitest-environment happy-dom */
import { catalogAssetUrl } from '@linearbits/shared/assets';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { PatternMemorySceneButton } from './PatternMemorySceneDialog';
import { getPatternMemoryScene } from './patternMemoryScenes';

const twoPointersSrc = catalogAssetUrl('memory-scenes/algorithms-house/two-pointers.webp');
const directedCycleSrc = catalogAssetUrl(
  'memory-scenes/algorithms-house/directed-cycle-detection.webp',
);

const lessonId = 'pattern-two-pointers';

describe('PatternMemorySceneButton', () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('does not render for a lesson without a pattern memory scene', () => {
    render(<PatternMemorySceneButton lessonId="not-a-pattern-lesson" />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('opens an accessible two-image deck with realistic art first and the SVG second', async () => {
    const scene = getPatternMemoryScene(lessonId)!;
    render(<PatternMemorySceneButton lessonId={lessonId} />);

    const trigger = screen.getByRole('button', {
      name: `Open memory scene for ${scene.title}`,
    });
    expect(trigger.getAttribute('title')).toBe(`Open memory scene for ${scene.title}`);
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: scene.sceneName });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(scene.title)).toBeTruthy();
    expect(screen.getByText(scene.room)).toBeTruthy();
    expect(screen.getByText(scene.anchor)).toBeTruthy();
    expect(screen.getByText(scene.recall)).toBeTruthy();
    expect(screen.getByText(scene.recognition)).toBeTruthy();
    expect(screen.getByText(scene.invariant)).toBeTruthy();
    expect(
      screen.queryByRole('region', { name: `Melody signature for ${scene.title}` }),
    ).toBeNull();
    const expandControl = screen.getByRole('button', { name: 'Expand memory room' });
    expect(expandControl.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(expandControl);
    expect(
      screen
        .getByRole('button', { name: 'Return memory room to compact view' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getByText(scene.pitfall)).toBeTruthy();
    expect(screen.getByText(scene.complexity)).toBeTruthy();
    expect(dialog.querySelectorAll('.pattern-memory-scene__move')).toHaveLength(3);
    expect(
      screen.queryByRole('region', { name: `Melody signature for ${scene.title}` }),
    ).toBeNull();
    expect(screen.queryByText('Blueprint')).toBeNull();
    expect(screen.queryByRole('button', { name: /play.*melody/i })).toBeNull();
    const realisticButton = screen.getByRole('button', { name: 'Show realistic memory image' });
    const svgButton = screen.getByRole('button', { name: 'Show original SVG scene' });
    expect(realisticButton.getAttribute('aria-pressed')).toBe('true');
    expect(svgButton.getAttribute('aria-pressed')).toBe('false');
    expect(
      dialog.querySelector(`img[data-pattern-scene-realistic="${lessonId}"]`)?.getAttribute('src'),
    ).toBe(twoPointersSrc);
    expect(dialog.querySelector(`svg[data-pattern-scene-art="${lessonId}"]`)).toBeNull();
    expect(
      dialog.querySelector('.pattern-memory-scene__art-stage [data-content-mark]'),
    ).toBeTruthy();

    fireEvent.click(svgButton);
    await waitFor(() => {
      expect(dialog.querySelector(`svg[data-pattern-scene-art="${lessonId}"]`)).toBeTruthy();
    });
    expect(realisticButton.getAttribute('aria-pressed')).toBe('false');
    expect(svgButton.getAttribute('aria-pressed')).toBe('true');
    expect(dialog.querySelector(`img[data-pattern-scene-realistic="${lessonId}"]`)).toBeNull();
    expect(dialog.querySelector('.pattern-memory-scene__art-stage [data-content-mark]')).toBeNull();
  });

  it('previews the matching realistic room on mouse hover', () => {
    const scene = getPatternMemoryScene(lessonId)!;
    render(<PatternMemorySceneButton lessonId={lessonId} />);
    const trigger = screen.getByRole('button', {
      name: `Open memory scene for ${scene.title}`,
    });

    expect(document.querySelector('[data-memory-room-preview]')).toBeNull();
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });

    const preview = document.querySelector<HTMLElement>(`[data-memory-room-preview="${lessonId}"]`);
    expect(preview?.querySelector('img')?.getAttribute('src')).toBe(twoPointersSrc);
    expect(preview?.querySelector('[data-content-mark]')).toBeTruthy();
    expect(preview?.textContent).toContain(scene.sceneName);
  });

  it('falls back to the SVG slide when the realistic image fails', async () => {
    render(<PatternMemorySceneButton lessonId={lessonId} />);
    fireEvent.click(screen.getByRole('button', { name: /Open memory scene/i }));

    const dialog = screen.getByRole('dialog');
    const image = dialog.querySelector(`img[data-pattern-scene-realistic="${lessonId}"]`);
    expect(image).toBeTruthy();
    if (!image) return;

    fireEvent.error(image);

    await waitFor(() => {
      expect(dialog.querySelector(`svg[data-pattern-scene-art="${lessonId}"]`)).toBeTruthy();
    });
    expect(
      screen.getByRole('button', { name: 'Show realistic memory image' }).hasAttribute('disabled'),
    ).toBe(true);
    expect(
      screen.getByRole('button', { name: 'Show original SVG scene' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('uses the supplemental directed-cycle image for the canvas lesson alias', () => {
    render(<PatternMemorySceneButton lessonId="cycle-detection" />);
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Open memory scene for Directed Graph Cycle Detection',
      }),
    );

    expect(
      screen
        .getByRole('dialog')
        .querySelector('img[data-pattern-scene-realistic="pattern-directed-cycle-detection"]')
        ?.getAttribute('src'),
    ).toBe(directedCycleSrc);

    fireEvent.click(screen.getByRole('button', { name: 'Expand memory room' }));
    expect(
      screen.queryByRole('region', {
        name: 'Melody signature for Directed Graph Cycle Detection',
      }),
    ).toBeNull();
  });

  it('closes from the close control, Escape, and the scrim', () => {
    render(<PatternMemorySceneButton lessonId={lessonId} />);
    const trigger = screen.getByRole('button', { name: /Open memory scene/i });

    fireEvent.click(trigger);
    expect(document.documentElement.style.overflow).toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Close memory scene' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.documentElement.style.overflow).toBe('');

    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.pointerDown(screen.getByTestId('pattern-memory-scene-dialog'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the open scene in the URL so a refresh reopens it', () => {
    const scene = getPatternMemoryScene(lessonId)!;
    const view = render(<PatternMemorySceneButton lessonId={lessonId} />);
    fireEvent.click(screen.getByRole('button', { name: /Open memory scene/i }));
    expect(new URLSearchParams(location.search).get('scene')).toBe(`pattern:${lessonId}`);

    view.unmount();
    render(<PatternMemorySceneButton lessonId={lessonId} />);
    expect(screen.getByRole('dialog', { name: scene.sceneName })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close memory scene' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(location.search).toBe('');
  });
});
