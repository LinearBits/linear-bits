/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';

import {
  DATA_STRUCTURES_CABIN_MEMORY_SCENE_IDS,
  dataStructuresCabinVideoAssetPath,
  palaceMemorySceneAssetPath,
} from '@/lib/memory/palaceMemorySceneAssets';
import { DataStructureCabinGalleryButton } from './DataStructureCabinGallery';
import {
  DATA_STRUCTURE_CABIN_SCENES,
  dataStructureCabinSceneIdForCourse,
} from './dataStructureCabinScenes';

describe('DataStructureCabinGalleryButton', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('keeps all twelve canonical Cabin rooms in route order', () => {
    expect(DATA_STRUCTURE_CABIN_SCENES.map(({ id }) => id)).toEqual([
      ...DATA_STRUCTURES_CABIN_MEMORY_SCENE_IDS,
    ]);
    expect(dataStructureCabinSceneIdForCourse('strings')).toBe('string');
    expect(dataStructureCabinSceneIdForCourse('stacks-queues')).toBe('stack');
    expect(dataStructureCabinSceneIdForCourse('graphs')).toBe('graph');
  });

  it('opens at the hub-relevant room and lets every Cabin image be selected', () => {
    render(<DataStructureCabinGalleryButton courseId="strings" />);

    const trigger = screen.getByRole('button', { name: 'Open Data Structures Cabin scenes' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'One Twine, Fixed Order' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(within(dialog).getByRole('button', { name: 'Expand memory room' })).toBeTruthy();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const roomDirectory = screen.getByRole('group', { name: 'Data Structures Cabin rooms' });
    const roomButtons = within(roomDirectory).getAllByRole('button');
    expect(roomButtons).toHaveLength(12);
    expect(
      dialog.querySelector('img[data-data-structure-cabin-scene="string"]')?.getAttribute('src'),
    ).toBe(palaceMemorySceneAssetPath('string'));
    expect(screen.getByRole('button', { name: 'View video' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'View video' }));
    expect(screen.getByLabelText('String cabin memory video').getAttribute('src')).toBe(
      dataStructuresCabinVideoAssetPath('string'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'View image' }));

    DATA_STRUCTURE_CABIN_SCENES.forEach((scene, index) => {
      fireEvent.click(roomButtons[index]!);
      expect(
        document
          .querySelector(`img[data-data-structure-cabin-scene="${scene.id}"]`)
          ?.getAttribute('src'),
      ).toBe(palaceMemorySceneAssetPath(scene.id));
    });

    fireEvent.click(roomButtons[0]!);
    expect(screen.getByRole('dialog', { name: 'Six Bays, One Reach' })).toBeTruthy();
    expect(
      dialog.querySelector('img[data-data-structure-cabin-scene="array"]')?.getAttribute('src'),
    ).toBe(palaceMemorySceneAssetPath('array'));

    fireEvent.click(screen.getByRole('button', { name: 'Next cabin room' }));
    expect(screen.getByRole('dialog', { name: 'The Rack Twice as Wide' })).toBeTruthy();
  });

  it('previews the hub-relevant Cabin room before opening', () => {
    render(<DataStructureCabinGalleryButton courseId="strings" />);
    const trigger = screen.getByRole('button', { name: 'Open Data Structures Cabin scenes' });

    expect(document.querySelector('[data-memory-room-preview]')).toBeNull();
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });

    const preview = document.querySelector<HTMLElement>('[data-memory-room-preview="string"]');
    expect(preview?.querySelector('img')?.getAttribute('src')).toBe(
      palaceMemorySceneAssetPath('string'),
    );
    expect(preview?.querySelector('[data-content-mark]')).toBeTruthy();
    expect(preview?.textContent).toContain('One Twine, Fixed Order');
  });

  it('hides recall across rooms and returns to the starting scene', () => {
    render(<DataStructureCabinGalleryButton courseId="strings" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Data Structures Cabin scenes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide recall line' }));
    const directory = screen.getByRole('group', { name: 'Data Structures Cabin rooms' });
    const rooms = within(directory).getAllByRole('button');
    fireEvent.keyDown(rooms[0]!, { key: 'End' });
    expect(document.activeElement).toBe(rooms.at(-1));
    fireEvent.click(rooms[0]!);
    expect(screen.queryByText(DATA_STRUCTURE_CABIN_SCENES[0]!.recall)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Return to / }));
    expect(screen.getByRole('dialog', { name: 'One Twine, Fixed Order' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal recall line' }));
    const start = DATA_STRUCTURE_CABIN_SCENES.find((entry) => entry.id === 'string')!;
    expect(screen.getByText(start.recall)).toBeTruthy();
  });

  it('goes back to the hub room after browsing, for the preview and the next opening', () => {
    vi.useFakeTimers();
    render(<DataStructureCabinGalleryButton courseId="strings" />);
    const trigger = screen.getByRole('button', { name: 'Open Data Structures Cabin scenes' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Next cabin room' }));
    fireEvent.click(screen.getByRole('button', { name: 'View video' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close Data Structures Cabin scenes' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    // Closing suppresses the trigger's preview for a beat.
    act(() => {
      vi.advanceTimersByTime(400);
    });

    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    expect(document.querySelector('[data-memory-room-preview="string"]')).toBeTruthy();

    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'One Twine, Fixed Order' })).toBeTruthy();
    expect(document.querySelector('video')).toBeNull();
  });

  it('shows the Database ranking hall from a lesson masthead button', () => {
    render(<DataStructureCabinGalleryButton variant="lesson" sceneId="database" />);

    fireEvent.click(screen.getByRole('button', { name: 'Open memory scene for Database' }));
    const dialog = screen.getByRole('dialog', { name: 'Grouping by Ranking' });
    expect(
      dialog.querySelector('img[data-data-structure-cabin-scene="database"]')?.getAttribute('src'),
    ).toBe(palaceMemorySceneAssetPath('database'));
    expect(screen.queryByRole('group', { name: 'Data Structures Cabin rooms' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'View video' }));
    expect(screen.getByLabelText('Database cabin memory video').getAttribute('src')).toBe(
      dataStructuresCabinVideoAssetPath('database'),
    );
  });

  it('shows one matching Cabin scene from a lesson masthead button', () => {
    render(<DataStructureCabinGalleryButton variant="lesson" sceneId="matrix" />);

    const trigger = screen.getByRole('button', { name: 'Open memory scene for Matrix' });
    expect(trigger.classList.contains('pattern-memory-scene-button')).toBe(true);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Row First, Then Column' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(
      dialog.querySelector('img[data-data-structure-cabin-scene="matrix"]')?.getAttribute('src'),
    ).toBe(palaceMemorySceneAssetPath('matrix'));
    expect(screen.queryByRole('group', { name: 'Data Structures Cabin rooms' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next cabin room' })).toBeNull();
  });

  it('keeps the cue available when an image fails and closes through every dialog exit', () => {
    render(<DataStructureCabinGalleryButton courseId="graphs" />);
    const trigger = screen.getByRole('button', { name: 'Open Data Structures Cabin scenes' });
    fireEvent.click(trigger);

    const graphImage = document.querySelector('img[data-data-structure-cabin-scene="graph"]');
    expect(graphImage).toBeTruthy();
    if (!graphImage) return;
    fireEvent.error(graphImage);
    expect(screen.getByRole('img', { name: 'Graph cabin artwork unavailable' })).toBeTruthy();
    expect(screen.getByText('The recall cue is still available below.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close Data Structures Cabin scenes' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.pointerDown(screen.getByTestId('data-structure-cabin-gallery-scrim'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lets a failed painting and a failed clip be tried again', () => {
    render(<DataStructureCabinGalleryButton courseId="strings" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Data Structures Cabin scenes' }));

    const image = document.querySelector('img[data-data-structure-cabin-scene="string"]');
    expect(image).toBeTruthy();
    if (!image) return;
    fireEvent.error(image);
    fireEvent.click(screen.getByRole('button', { name: 'Try the painting again' }));
    expect(document.querySelector('img[data-data-structure-cabin-scene="string"]')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'View video' }));
    fireEvent.error(screen.getByLabelText('String cabin memory video'));
    fireEvent.click(screen.getByRole('button', { name: 'Try the video again' }));
    expect(screen.getByLabelText('String cabin memory video').getAttribute('src')).toBe(
      dataStructuresCabinVideoAssetPath('string'),
    );
  });
});
