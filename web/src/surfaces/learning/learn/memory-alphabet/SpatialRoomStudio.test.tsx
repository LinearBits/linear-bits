/** @vitest-environment happy-dom */
import { forwardRef, useRef, useState } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EMPTY_MEMORY_ALPHABET_ROOM,
  type MemoryAlphabetRoom,
} from '@/store/user-prefs/memoryAlphabetRoom';
import {
  SpatialRoomStudio,
  SPATIAL_ROOM_TEXT,
  type SpatialRoomStudioProps,
} from './SpatialRoomStudio';
import { roomLocusLabel } from './spatialRoomModel';

const download = vi.hoisted(() => vi.fn());
vi.mock('./spatialRoomExport', () => ({ exportRoomItemSvg: download }));
vi.mock('./RoomItemArtwork', () => ({
  RoomItemArtwork: forwardRef<
    SVGSVGElement,
    { item: { locus: string; cueId: string; time: string } }
  >(function Artwork({ item }, ref) {
    return (
      <svg
        ref={ref}
        data-locus={item.locus}
        data-cue={item.cueId}
        data-time={item.time}
        aria-label="Item preview"
      />
    );
  }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const words = SPATIAL_ROOM_TEXT.en;
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const change = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const value = (name: string) => (screen.getByLabelText(name) as HTMLInputElement).value;
const item = {
  id: 'item-one',
  locus: 'entry' as const,
  cueId: 'entry' as const,
  pegId: 'n0',
  optionId: 'n0-moon-diner',
  memory: 'Bring the moon tickets',
  timeCue: 'dawn' as const,
  time: '06:00',
};
function setup(overrides: Partial<SpatialRoomStudioProps> = {}) {
  const replace = vi.fn((_room: MemoryAlphabetRoom) => true);
  const save = vi.fn();
  const dirty = vi.fn();
  let prepare: (() => boolean) | null = null;
  let undoPrepared = () => {};
  const { room: _room, ...componentOverrides } = overrides;
  let latestRoom = overrides.room ?? EMPTY_MEMORY_ALPHABET_ROOM;
  let setActive: (active: boolean) => void = () => {};
  function Harness() {
    const [room, setRoom] = useState(latestRoom);
    const [active, setActiveState] = useState(overrides.active ?? true);
    setActive = setActiveState;
    const preparation = useRef<(() => boolean) | null>(null);
    undoPrepared = () => {
      preparation.current?.();
      latestRoom = room;
      setRoom(room);
    };
    return (
      <SpatialRoomStudio
        choices={{ n0: 'n0-moon-diner' }}
        room={room}
        onReplaceRoom={(next) => {
          if (!replace(next)) return false;
          latestRoom = next;
          setRoom(next);
          return true;
        }}
        onRequestSave={() => {
          if (!preparation.current || preparation.current()) save(latestRoom);
        }}
        isSignedIn
        disabled={false}
        language="en"
        onSavePreparationChange={(next) => {
          preparation.current = next;
          prepare = next;
        }}
        onDraftDirtyChange={dirty}
        {...componentOverrides}
        active={active}
      />
    );
  }
  const view = render(<Harness />);
  return {
    ...view,
    replace,
    save,
    dirty,
    prepare: () => prepare?.(),
    undoPrepared: () => undoPrepared(),
    latestRoom: () => latestRoom,
    setActive: (active: boolean) => setActive(active),
  };
}

describe('SpatialRoomStudio', () => {
  it('releases artwork while inactive and restores the draft when reopened', () => {
    const view = setup({ room: { ...EMPTY_MEMORY_ALPHABET_ROOM, items: [item] } });
    change(words.memory, 'My unplaced draft');
    expect(document.querySelector('.mas-room__preview svg')).not.toBeNull();
    expect(document.querySelector('.mas-room__slot svg')).not.toBeNull();
    act(() => view.setActive(false));
    expect(document.querySelector('.mas-room__preview svg')).toBeNull();
    expect(document.querySelector('.mas-room__slot svg')).toBeNull();
    expect(value(words.memory)).toBe('My unplaced draft');
    act(() => view.setActive(true));
    expect(document.querySelector('.mas-room__preview svg')).not.toBeNull();
    expect(document.querySelector('.mas-room__slot svg')).not.toBeNull();
    expect(value(words.memory)).toBe('My unplaced draft');
  });

  it('starts with six keyboard-accessible places and does not stage an untouched empty form', () => {
    const view = setup();
    const map = screen.getByRole('group', { name: words.map });
    expect(within(map).getAllByRole('button')).toHaveLength(6);
    expect(map.getAttribute('dir')).toBe('ltr');
    expect((screen.getByRole('button', { name: words.place }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    act(() => expect(view.prepare()).toBe(true));
    expect(view.replace).not.toHaveBeenCalled();
  });
  it('places an actual alphabet picture with a compatible relation, memory and preset time', () => {
    const view = setup();
    change(words.memory, 'Bring the moon tickets');
    click(words.cueNames.inside);
    click(/^Dawn/);
    click(words.place);
    expect(view.replace).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          expect.objectContaining({
            pegId: 'n0',
            optionId: 'n0-moon-diner',
            locus: 'entry',
            cueId: 'inside',
            memory: 'Bring the moon tickets',
            timeCue: 'dawn',
            time: '06:00',
          }),
        ],
      }),
    );
    expect(view.dirty).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole('button', { name: 'Entrance: Bring the moon tickets' })).toBeTruthy();
    expect(view.save).not.toHaveBeenCalled();
  });
  it('stages a valid unplaced draft exactly once before account Save or guest handoff', () => {
    const view = setup();
    change(words.memory, 'Exact saved draft');
    click(words.save);
    expect(view.replace).toHaveBeenCalledOnce();
    expect(view.save).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [expect.objectContaining({ memory: 'Exact saved draft' })],
      }),
    );
    expect(view.replace.mock.invocationCallOrder[0]).toBeLessThan(
      view.save.mock.invocationCallOrder[0]!,
    );
    view.unmount();
    const guest = setup({ isSignedIn: false });
    change(words.memory, 'Guest memory');
    click(words.signIn);
    expect(guest.save).toHaveBeenCalledWith(
      expect.objectContaining({ items: [expect.objectContaining({ memory: 'Guest memory' })] }),
    );
  });
  it('synchronizes a prepared item when Undo restores the same prior external room', () => {
    const view = setup();
    change(words.memory, 'Unplaced draft');
    act(() => view.undoPrepared());
    expect(view.latestRoom().items).toEqual([]);
    expect(value(words.memory)).toBe('');
    expect(view.dirty).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole('button', { name: 'Entrance: Empty place' })).toBeTruthy();
  });
  it('refuses invalid pending edits and failed persistence instead of reporting success', () => {
    const view = setup();
    click(words.cueNames.inside);
    click(words.save);
    expect(view.save).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain(words.invalid);
    change(words.memory, 'Valid memory');
    view.replace.mockReturnValue(false);
    click(words.save);
    expect(view.save).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain(words.failed);
  });
  it('blocks impossible spatial choices and moving into an occupied place', () => {
    setup({
      room: {
        version: 1,
        title: 'Study room',
        items: [
          item,
          { ...item, id: 'second', locus: 'center', cueId: 'inside', memory: 'A second fact' },
        ],
      },
    });
    expect(
      (screen.getByRole('button', { name: words.cueNames.far }) as HTMLButtonElement).disabled,
    ).toBe(true);
    const center = within(screen.getByLabelText(words.location)).getByRole('option', {
      name: roomLocusLabel('center'),
    });
    expect((center as HTMLOptionElement).disabled).toBe(true);
    change(words.location, 'back-wall');
    expect(screen.getByRole('alert').textContent).toContain(words.incompatible);
    expect(
      (screen.getByRole('button', { name: words.cueNames.far }) as HTMLButtonElement).disabled,
    ).toBe(false);
    click(words.cueNames.far);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('protects unplaced edits when changing room slots and restores the selected item after cancel', () => {
    setup();
    change(words.memory, 'Do not lose this');
    click(/^Back wall:/);
    expect(screen.getByRole('alert').textContent).toContain(words.discardPrompt);
    click(words.cancel);
    expect(value(words.memory)).toBe('Do not lose this');
    click(/^Back wall:/);
    click(words.discard);
    expect(value(words.memory)).toBe('');
    expect(value(words.location)).toBe('back-wall');
  });
  it('returns focus to the slot that raised the discard prompt once it is cancelled', () => {
    setup();
    change(words.memory, 'Do not lose this');
    const slot = screen.getByRole('button', { name: /^Back wall:/ });
    slot.focus();
    fireEvent.click(slot);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: words.cancel }));
    click(words.cancel);
    expect(document.activeElement).toBe(slot);
  });
  it('keeps custom clock time exact and snapshots changed picture options', () => {
    const view = setup();
    change(words.memory, 'A 9:45 appointment');
    click(words.custom);
    change(words.clock, '09:45');
    change(words.picture, 'n0-undersea-heist');
    click(words.place);
    expect(view.latestRoom().items[0]).toMatchObject({
      timeCue: 'custom',
      time: '09:45',
      optionId: 'n0-undersea-heist',
    });
    const preview = document.querySelector('.mas-room__preview svg');
    expect(preview?.getAttribute('data-time')).toBe('09:45');
  });
  it('commits native time input events before placing and walkthrough', () => {
    const view = setup();
    change(words.memory, 'An 8:30 memory');
    click(words.custom);
    fireEvent.input(screen.getByLabelText(words.clock), { target: { value: '08:30' } });
    expect(document.querySelector('.mas-room__preview svg')?.getAttribute('data-time')).toBe(
      '08:30',
    );
    click(words.place);
    click(words.walkthrough);
    expect(view.latestRoom().items[0]?.time).toBe('08:30');
    expect(document.querySelector('.mas-room__preview svg')?.getAttribute('data-time')).toBe(
      '08:30',
    );
  });
  it('walks stable occupied places in order and removes an item only after confirmation', () => {
    const view = setup({
      room: {
        version: 1,
        title: 'Study room',
        items: [
          item,
          { ...item, id: 'back', locus: 'back-wall', cueId: 'far', memory: 'A far memory' },
        ],
      },
    });
    click(words.walkthrough);
    expect(screen.queryByLabelText(words.memory)).toBeNull();
    click(words.next);
    expect(screen.getByRole('heading', { name: 'A far memory' })).toBeTruthy();
    click(words.previous);
    expect(screen.getByRole('heading', { name: item.memory })).toBeTruthy();
    click(words.editMode);
    click(words.remove);
    expect(view.replace).not.toHaveBeenCalled();
    const confirmation = screen.getByRole('group', { name: words.confirmRemove });
    fireEvent.click(within(confirmation).getByRole('button', { name: words.remove }));
    expect(view.latestRoom().items).toHaveLength(1);
    expect(value(words.memory)).toBe('');
    act(() => expect(view.prepare()).toBe(true));
    expect(view.replace).toHaveBeenCalledOnce();
  });
  it('stages a title-only edit and gates SVG export behind sign-in', () => {
    const view = setup();
    change(words.roomTitle, 'My quiet study');
    act(() => expect(view.prepare()).toBe(true));
    expect(view.latestRoom()).toMatchObject({ title: 'My quiet study', items: [] });
    view.unmount();
    const guest = setup({ isSignedIn: false });
    change(words.memory, 'Guest SVG');
    click(words.export);
    expect(download).not.toHaveBeenCalled();
    expect(guest.save).toHaveBeenCalledOnce();
    guest.unmount();
    setup();
    change(words.memory, 'Downloadable SVG');
    click(words.export);
    expect(download).toHaveBeenCalledWith(
      expect.any(SVGSVGElement),
      expect.objectContaining({ memory: 'Downloadable SVG' }),
      'My memory room',
    );
  });
  it('reports SVG export failure and retains the complete draft for retry', () => {
    setup();
    change(words.memory, 'Keep this item if download fails');
    download.mockImplementationOnce(() => {
      throw new Error('download denied');
    });
    click(words.export);
    expect(screen.getByRole('status').textContent).toContain(words.exportFailed);
    expect(value(words.memory)).toBe('Keep this item if download fails');
  });
  it.each(['es', 'fr', 'ar'] as const)(
    'translates controls in %s while retaining physical room orientation',
    (language) => {
      setup({ language });
      const text = SPATIAL_ROOM_TEXT[language];
      expect(screen.getByRole('region', { name: text.personal }).getAttribute('dir')).toBe(
        language === 'ar' ? 'rtl' : 'ltr',
      );
      expect(screen.getByRole('group', { name: text.map }).getAttribute('dir')).toBe('ltr');
      expect(screen.getByLabelText(text.memory)).toBeTruthy();
      expect(screen.getByRole('button', { name: text.cueNames.between })).toBeTruthy();
    },
  );
});
